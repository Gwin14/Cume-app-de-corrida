import CoreLocation
import ExpoModulesCore
import HealthKit

/// Times are epoch milliseconds.
struct Interval: Record {
  @Field var from: Double = 0
  @Field var to: Double = 0
}

struct Sample: Record {
  @Field var from: Double = 0
  @Field var to: Double = 0
  @Field var value: Double = 0
}

struct RoutePoint: Record {
  @Field var lat: Double = 0
  @Field var lng: Double = 0
  @Field var alt: Double? = nil
  @Field var t: Double = 0
  @Field var speed: Double = -1
  @Field var course: Double = -1
}

struct WorkoutPayload: Record {
  /// HKWorkoutActivityType raw value
  @Field var activityType: Int = 37
  @Field var indoor: Bool = false
  @Field var start: Double = 0
  @Field var end: Double = 0
  @Field var distanceM: Double = 0
  @Field var energyKcal: Double = 0
  @Field var elevationM: Double = 0
  @Field var flights: Double = 0
  @Field var pauses: [Interval] = []
  @Field var laps: [Interval] = []
  @Field var distance: [Sample] = []
  @Field var energy: [Sample] = []
  @Field var steps: [Sample] = []
  @Field var route: [RoutePoint] = []
  /// stable id of the activity in the app (HKMetadataKeyExternalUUID)
  @Field var externalId: String = ""
}

private func date(_ ms: Double) -> Date { Date(timeIntervalSince1970: ms / 1000) }

private func sample(_ from: Double, _ to: Double, _ value: Double) -> Sample {
  var s = Sample()
  s.from = from
  s.to = to
  s.value = value
  return s
}

private struct WriterError: LocalizedError {
  let errorDescription: String?
  init(_ message: String) { errorDescription = message }
}

public class HealthWriterModule: Module {
  private let store = HKHealthStore()

  public func definition() -> ModuleDefinition {
    Name("HealthWriter")

    Function("isAvailable") { () -> Bool in
      HKHealthStore.isHealthDataAvailable()
    }

    /// Resolves with the HKWorkout UUID.
    AsyncFunction("saveWorkoutAsync") { (p: WorkoutPayload) async throws -> String in
      guard HKHealthStore.isHealthDataAvailable() else { throw WriterError("HealthKit indisponível") }
      let start = date(p.start)
      let end = max(date(p.end), start.addingTimeInterval(1))
      let within = { (d: Date) in min(max(d, start), end) }

      let config = HKWorkoutConfiguration()
      config.activityType = HKWorkoutActivityType(rawValue: UInt(p.activityType)) ?? .running
      config.locationType = p.indoor ? .indoor : .outdoor

      let builder = HKWorkoutBuilder(healthStore: self.store, configuration: config, device: .local())
      try await builder.beginCollection(at: start)

      // each kind on its own: a type the user didn't authorize must not sink the workout
      func quantities(_ id: HKQuantityTypeIdentifier, _ unit: HKUnit, _ list: [Sample]) -> [HKSample] {
        let type = HKQuantityType(id)
        return list.compactMap { s in
          let a = within(date(s.from))
          let b = within(date(s.to))
          guard s.value > 0, b > a else { return nil }
          return HKQuantitySample(type: type, quantity: HKQuantity(unit: unit, doubleValue: s.value), start: a, end: b)
        }
      }
      var distance = quantities(.distanceWalkingRunning, .meter(), p.distance)
      if distance.isEmpty && p.distanceM > 0 {
        distance = quantities(.distanceWalkingRunning, .meter(), [sample(p.start, p.end, p.distanceM)])
      }
      var energy = quantities(.activeEnergyBurned, .kilocalorie(), p.energy)
      if energy.isEmpty && p.energyKcal > 0 {
        energy = quantities(.activeEnergyBurned, .kilocalorie(), [sample(p.start, p.end, p.energyKcal)])
      }
      let steps = quantities(.stepCount, .count(), p.steps)
      let flights = p.flights >= 1 ? quantities(.flightsClimbed, .count(), [sample(p.start, p.end, p.flights.rounded())]) : []
      for group in [distance, energy, steps, flights] where !group.isEmpty {
        try? await builder.addSamples(group)
      }

      var events: [HKWorkoutEvent] = []
      for pause in p.pauses {
        let a = within(date(pause.from))
        let b = within(date(pause.to))
        guard b > a else { continue }
        events.append(HKWorkoutEvent(type: .pause, dateInterval: DateInterval(start: a, duration: 0), metadata: nil))
        events.append(HKWorkoutEvent(type: .resume, dateInterval: DateInterval(start: b, duration: 0), metadata: nil))
      }
      for lap in p.laps {
        let a = within(date(lap.from))
        let b = within(date(lap.to))
        guard b > a else { continue }
        events.append(HKWorkoutEvent(type: .segment, dateInterval: DateInterval(start: a, end: b), metadata: nil))
      }
      if !events.isEmpty { try? await builder.addWorkoutEvents(events) }

      var meta: [String: Any] = [HKMetadataKeyIndoorWorkout: p.indoor]
      if p.elevationM > 0 { meta[HKMetadataKeyElevationAscended] = HKQuantity(unit: .meter(), doubleValue: p.elevationM) }
      if !p.externalId.isEmpty { meta[HKMetadataKeyExternalUUID] = p.externalId }
      try? await builder.addMetadata(meta)

      try await builder.endCollection(at: end)
      guard let workout = try await builder.finishWorkout() else {
        throw WriterError("O Apple Saúde não salvou o treino")
      }

      if p.route.count > 1 {
        let locations = p.route.map { r in
          CLLocation(
            coordinate: CLLocationCoordinate2D(latitude: r.lat, longitude: r.lng),
            altitude: r.alt ?? 0,
            horizontalAccuracy: 5,
            verticalAccuracy: r.alt == nil ? -1 : 8,
            course: r.course,
            speed: r.speed,
            timestamp: within(date(r.t))
          )
        }
        let routeBuilder = HKWorkoutRouteBuilder(healthStore: self.store, device: .local())
        do {
          try await routeBuilder.insertRouteData(locations)
          _ = try await routeBuilder.finishRoute(with: workout, metadata: nil)
        } catch {
          // the workout itself is saved; a missing route permission only drops the map
        }
      }
      return workout.uuid.uuidString
    }
  }
}
