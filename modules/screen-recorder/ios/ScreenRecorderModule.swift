import AVFoundation
import CoreImage
import ExpoModulesCore
import ReplayKit
import UIKit

struct RecordOptions: Record {
  /// region to keep, in window points
  @Field var x: Double = 0
  @Field var y: Double = 0
  @Field var width: Double = 0
  @Field var height: Double = 0
  /// width of the output video in pixels (height follows the region's aspect)
  @Field var outputWidth: Int = 1080
}

public class ScreenRecorderModule: Module {
  private var clip: ClipRecorder?

  public func definition() -> ModuleDefinition {
    Name("ScreenRecorder")

    Function("isAvailable") { () -> Bool in
      RPScreenRecorder.shared().isAvailable
    }

    AsyncFunction("startAsync") { (options: RecordOptions, promise: Promise) in
      if self.clip != nil {
        promise.reject("E_BUSY", "Uma gravação já está em andamento.")
        return
      }
      let screen = UIScreen.main.bounds.size
      let region = CGRect(x: options.x, y: options.y, width: options.width, height: options.height)
        .intersection(CGRect(origin: .zero, size: screen))
      guard region.width > 10, region.height > 10 else {
        promise.reject("E_REGION", "Região de gravação inválida.")
        return
      }
      let clip = ClipRecorder(region: region, screen: screen, outputWidth: max(2, options.outputWidth))
      self.clip = clip
      clip.start { error in
        if let error {
          self.clip = nil
          promise.reject("E_START", error.localizedDescription)
        } else {
          promise.resolve(nil)
        }
      }
    }.runOnQueue(.main)

    AsyncFunction("stopAsync") { (promise: Promise) in
      guard let clip = self.clip else {
        promise.reject("E_IDLE", "Nenhuma gravação em andamento.")
        return
      }
      self.clip = nil
      clip.stop { result in
        switch result {
        case .success(let url): promise.resolve(url.absoluteString)
        case .failure(let error): promise.reject("E_STOP", error.localizedDescription)
        }
      }
    }.runOnQueue(.main)

    AsyncFunction("cancelAsync") { () in
      guard let clip = self.clip else { return }
      self.clip = nil
      clip.stop { result in
        if case .success(let url) = result { try? FileManager.default.removeItem(at: url) }
      }
    }.runOnQueue(.main)
  }
}

private struct RecorderError: LocalizedError {
  let errorDescription: String?
  init(_ message: String) { errorDescription = message }
}

/// Captures the app's screen with ReplayKit, crops every frame to `region`
/// and writes an H.264 MP4.
private final class ClipRecorder {
  private let region: CGRect
  private let screen: CGSize
  private let outSize: CGSize
  private let queue = DispatchQueue(label: "app.cume.screen-recorder")
  private let ci = CIContext(options: [.cacheIntermediates: false])
  private let color = CGColorSpaceCreateDeviceRGB()
  private let url: URL
  private var writer: AVAssetWriter?
  private var input: AVAssetWriterInput?
  private var adaptor: AVAssetWriterInputPixelBufferAdaptor?
  private var started = false
  private var stopping = false
  private var frames = 0

  init(region: CGRect, screen: CGSize, outputWidth: Int) {
    self.region = region
    self.screen = screen
    let w = Double(outputWidth - outputWidth % 2)
    var h = (w * region.height / region.width).rounded()
    h -= h.truncatingRemainder(dividingBy: 2)
    outSize = CGSize(width: w, height: h)
    url = FileManager.default.temporaryDirectory.appendingPathComponent("cume-replay-\(UUID().uuidString).mp4")
  }

  func start(_ done: @escaping (Error?) -> Void) {
    do {
      try setUpWriter()
    } catch {
      done(error)
      return
    }
    let rec = RPScreenRecorder.shared()
    rec.isMicrophoneEnabled = false
    rec.startCapture(handler: { [weak self] buffer, type, error in
      guard let self, error == nil, type == .video else { return }
      self.queue.sync { self.append(buffer) }
    }, completionHandler: { error in
      DispatchQueue.main.async { done(error) }
    })
  }

  func stop(_ done: @escaping (Result<URL, Error>) -> Void) {
    RPScreenRecorder.shared().stopCapture { [weak self] _ in
      guard let self else { return }
      self.queue.async {
        self.stopping = true
        guard let writer = self.writer, self.started, self.frames > 0 else {
          self.writer?.cancelWriting()
          DispatchQueue.main.async { done(.failure(RecorderError("Nenhum quadro foi gravado."))) }
          return
        }
        self.input?.markAsFinished()
        writer.finishWriting {
          DispatchQueue.main.async {
            if writer.status == .completed { done(.success(self.url)) }
            else { done(.failure(writer.error ?? RecorderError("Falha ao finalizar o vídeo."))) }
          }
        }
      }
    }
  }

  private func setUpWriter() throws {
    try? FileManager.default.removeItem(at: url)
    let writer = try AVAssetWriter(outputURL: url, fileType: .mp4)
    let settings: [String: Any] = [
      AVVideoCodecKey: AVVideoCodecType.h264,
      AVVideoWidthKey: outSize.width,
      AVVideoHeightKey: outSize.height,
      AVVideoCompressionPropertiesKey: [
        AVVideoAverageBitRateKey: 12_000_000,
        AVVideoProfileLevelKey: AVVideoProfileLevelH264HighAutoLevel,
        AVVideoExpectedSourceFrameRateKey: 60,
      ],
    ]
    let input = AVAssetWriterInput(mediaType: .video, outputSettings: settings)
    input.expectsMediaDataInRealTime = true
    let adaptor = AVAssetWriterInputPixelBufferAdaptor(
      assetWriterInput: input,
      sourcePixelBufferAttributes: [
        kCVPixelBufferPixelFormatTypeKey as String: kCVPixelFormatType_32BGRA,
        kCVPixelBufferWidthKey as String: outSize.width,
        kCVPixelBufferHeightKey as String: outSize.height,
        kCVPixelBufferIOSurfacePropertiesKey as String: [:] as [String: Any],
      ]
    )
    guard writer.canAdd(input) else { throw RecorderError("Não foi possível configurar o vídeo.") }
    writer.add(input)
    writer.shouldOptimizeForNetworkUse = true
    self.writer = writer
    self.input = input
    self.adaptor = adaptor
  }

  private func append(_ buffer: CMSampleBuffer) {
    guard !stopping, let writer, let input, let adaptor,
          CMSampleBufferDataIsReady(buffer),
          let pixels = CMSampleBufferGetImageBuffer(buffer) else { return }
    let time = CMSampleBufferGetPresentationTimeStamp(buffer)
    if !started {
      guard writer.startWriting() else { return }
      writer.startSession(atSourceTime: time)
      started = true
    }
    guard writer.status == .writing, input.isReadyForMoreMediaData, let pool = adaptor.pixelBufferPool else { return }

    // buffer pixels per screen point (ReplayKit delivers the native resolution)
    let bw = CGFloat(CVPixelBufferGetWidth(pixels))
    let bh = CGFloat(CVPixelBufferGetHeight(pixels))
    let sx = bw / screen.width
    let sy = bh / screen.height
    // Core Image's origin is bottom-left
    let crop = CGRect(
      x: region.minX * sx,
      y: (screen.height - region.maxY) * sy,
      width: region.width * sx,
      height: region.height * sy
    )
    let image = CIImage(cvPixelBuffer: pixels)
      .cropped(to: crop)
      .transformed(by: CGAffineTransform(translationX: -crop.minX, y: -crop.minY))
      .transformed(by: CGAffineTransform(scaleX: outSize.width / crop.width, y: outSize.height / crop.height))

    var out: CVPixelBuffer?
    guard CVPixelBufferPoolCreatePixelBuffer(nil, pool, &out) == kCVReturnSuccess, let out else { return }
    ci.render(image, to: out, bounds: CGRect(origin: .zero, size: outSize), colorSpace: color)
    if adaptor.append(out, withPresentationTime: time) { frames += 1 }
  }
}
