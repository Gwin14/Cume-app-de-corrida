import CloudKit
import ExpoModulesCore
import UIKit

/// Group expeditions on the CloudKit *public* database of iCloud.app.cume.ios.
///
/// Two record types (create the indexes in the CloudKit console, see README):
/// - `Expedition` (recordName `exp-<code>`): written once by the creator.
/// - `ExpeditionMember` (recordName `m-<code>-<user>`): each member writes only
///   their own record — public records are world-readable, creator-writable.
///   Fields: code (QUERYABLE), name, avatar (asset), climbed, activities, updatedAt.
///
/// Only the group code, display name, a small avatar and the climbed altitude
/// leave the device. Routes and locations never do.
/// Times cross the bridge as epoch milliseconds.

struct GroupInput: Record {
  @Field var code: String = ""
  @Field var name: String = ""
  @Field var landmarkId: String = ""
  @Field var startAt: Double = 0
  @Field var endAt: Double = 0
  @Field var metersPerKm: Double = 10
  @Field var ownerName: String = ""
}

struct MemberInput: Record {
  @Field var code: String = ""
  @Field var name: String = ""
  /// local file:// image; resized to a small JPEG before upload
  @Field var avatarUri: String? = nil
  @Field var climbed: Double = 0
  @Field var activities: Int = 0
}

private struct CloudError: LocalizedError {
  let errorDescription: String?
  init(_ message: String) { errorDescription = message }
}

private let containerId = "iCloud.app.cume.ios"
private let groupType = "Expedition"
private let memberType = "ExpeditionMember"

private func ms(_ d: Date?) -> Double { (d?.timeIntervalSince1970 ?? 0) * 1000 }
private func date(_ ms: Double) -> Date { Date(timeIntervalSince1970: ms / 1000) }

public class CloudGroupsModule: Module {
  private lazy var container = CKContainer(identifier: containerId)
  private var db: CKDatabase { container.publicCloudDatabase }

  public func definition() -> ModuleDefinition {
    Name("CloudGroups")

    Function("isAvailable") { () -> Bool in
      true
    }

    /// "available" | "noAccount" | "restricted" | "temporarilyUnavailable" | "couldNotDetermine"
    AsyncFunction("accountStatusAsync") { () async throws -> String in
      switch try await self.container.accountStatus() {
      case .available: return "available"
      case .noAccount: return "noAccount"
      case .restricted: return "restricted"
      case .temporarilyUnavailable: return "temporarilyUnavailable"
      default: return "couldNotDetermine"
      }
    }

    /// Stable, opaque id of this iCloud user for this container.
    AsyncFunction("userIdAsync") { () async throws -> String in
      try await self.userId()
    }

    AsyncFunction("createGroupAsync") { (g: GroupInput) async throws in
      let r = CKRecord(recordType: groupType, recordID: CKRecord.ID(recordName: "exp-\(g.code)"))
      r["code"] = g.code as CKRecordValue
      r["name"] = g.name as CKRecordValue
      r["landmarkId"] = g.landmarkId as CKRecordValue
      r["startAt"] = date(g.startAt) as CKRecordValue
      r["endAt"] = date(g.endAt) as CKRecordValue
      r["metersPerKm"] = g.metersPerKm as CKRecordValue
      r["ownerName"] = g.ownerName as CKRecordValue
      // .ifServerRecordUnchanged on a new record fails if the code is taken
      _ = try await self.db.modifyRecords(saving: [r], deleting: [], savePolicy: .ifServerRecordUnchanged)
    }

    AsyncFunction("fetchGroupAsync") { (code: String) async throws -> [String: Any]? in
      do {
        let r = try await self.db.record(for: CKRecord.ID(recordName: "exp-\(code)"))
        // records I created report the placeholder owner name: resolve it to my id
        var owner = r.creatorUserRecordID?.recordName ?? ""
        if owner == CKCurrentUserDefaultName { owner = (try? await self.userId()) ?? owner }
        return [
          "code": r["code"] as? String ?? code,
          "name": r["name"] as? String ?? "",
          "landmarkId": r["landmarkId"] as? String ?? "",
          "startAt": ms(r["startAt"] as? Date),
          "endAt": ms(r["endAt"] as? Date),
          "metersPerKm": r["metersPerKm"] as? Double ?? 10,
          "ownerName": r["ownerName"] as? String ?? "",
          "ownerId": owner,
        ]
      } catch let e as CKError where e.code == .unknownItem {
        return nil
      }
    }

    /// Upserts this user's member record (only theirs: public records are creator-writable).
    AsyncFunction("saveMemberAsync") { (m: MemberInput) async throws in
      let uid = try await self.userId()
      let r = CKRecord(recordType: memberType, recordID: CKRecord.ID(recordName: "m-\(m.code)-\(uid)"))
      r["code"] = m.code as CKRecordValue
      r["name"] = m.name as CKRecordValue
      r["climbed"] = m.climbed as CKRecordValue
      r["activities"] = m.activities as CKRecordValue
      r["updatedAt"] = Date() as CKRecordValue
      if let uri = m.avatarUri, let file = Self.smallJpeg(uri) {
        r["avatar"] = CKAsset(fileURL: file)
      }
      _ = try await self.db.modifyRecords(saving: [r], deleting: [], savePolicy: .allKeys)
    }

    AsyncFunction("fetchMembersAsync") { (code: String) async throws -> [[String: Any]] in
      let me = try? await self.userId()
      let q = CKQuery(recordType: memberType, predicate: NSPredicate(format: "code == %@", code))
      var out: [[String: Any]] = []
      var cursor: CKQueryOperation.Cursor? = nil
      var first = true
      while first || cursor != nil {
        let page: (matchResults: [(CKRecord.ID, Result<CKRecord, Error>)], queryCursor: CKQueryOperation.Cursor?)
        if let c = cursor {
          page = try await self.db.records(continuingMatchFrom: c, resultsLimit: 200)
        } else {
          page = try await self.db.records(matching: q, resultsLimit: 200)
        }
        first = false
        cursor = page.queryCursor
        for (_, res) in page.matchResults {
          guard case .success(let r) = res else { continue }
          let uid = r.recordID.recordName.replacingOccurrences(of: "m-\(code)-", with: "")
          var avatar: String? = nil
          if let asset = r["avatar"] as? CKAsset, let src = asset.fileURL {
            avatar = Self.cacheAvatar(src, name: "\(code)-\(uid)")
          }
          var m: [String: Any] = [
            "id": uid,
            "name": r["name"] as? String ?? "",
            "climbed": r["climbed"] as? Double ?? 0,
            "activities": r["activities"] as? Int ?? 0,
            "updatedAt": ms(r["updatedAt"] as? Date),
            "isMe": uid == me,
          ]
          if let avatar { m["avatarUri"] = avatar }
          out.append(m)
        }
      }
      return out
    }

    /// Removes this user's member record.
    AsyncFunction("leaveGroupAsync") { (code: String) async throws in
      let uid = try await self.userId()
      do {
        _ = try await self.db.deleteRecord(withID: CKRecord.ID(recordName: "m-\(code)-\(uid)"))
      } catch let e as CKError where e.code == .unknownItem {
        // never synced: nothing to remove
      }
    }

    /// Creator only: removes the group record (members' records become orphans and are ignored).
    AsyncFunction("deleteGroupAsync") { (code: String) async throws in
      do {
        _ = try await self.db.deleteRecord(withID: CKRecord.ID(recordName: "exp-\(code)"))
      } catch let e as CKError where e.code == .unknownItem {
        // already gone
      }
    }
  }

  private func userId() async throws -> String {
    guard try await container.accountStatus() == .available else { throw CloudError("noAccount") }
    return try await container.userRecordID().recordName
  }

  /// 128 px JPEG copy in tmp, so the record stays tiny.
  private static func smallJpeg(_ uri: String) -> URL? {
    let path = uri.hasPrefix("file://") ? (URL(string: uri)?.path ?? uri) : uri
    guard let img = UIImage(contentsOfFile: path) else { return nil }
    let side: CGFloat = 128
    let scale = side / max(1, min(img.size.width, img.size.height))
    let size = CGSize(width: img.size.width * scale, height: img.size.height * scale)
    let format = UIGraphicsImageRendererFormat()
    format.scale = 1
    let small = UIGraphicsImageRenderer(size: CGSize(width: side, height: side), format: format).image { _ in
      img.draw(in: CGRect(x: (side - size.width) / 2, y: (side - size.height) / 2, width: size.width, height: size.height))
    }
    guard let data = small.jpegData(compressionQuality: 0.7) else { return nil }
    let url = FileManager.default.temporaryDirectory.appendingPathComponent("cume-avatar-\(UUID().uuidString).jpg")
    do {
      try data.write(to: url)
      return url
    } catch {
      return nil
    }
  }

  /// CKAsset files are temporary: copy them to Caches so <Image> can load them later.
  private static func cacheAvatar(_ src: URL, name: String) -> String? {
    let fm = FileManager.default
    guard let caches = fm.urls(for: .cachesDirectory, in: .userDomainMask).first else { return nil }
    let dir = caches.appendingPathComponent("cume-groups", isDirectory: true)
    try? fm.createDirectory(at: dir, withIntermediateDirectories: true)
    let dest = dir.appendingPathComponent("\(name).jpg")
    try? fm.removeItem(at: dest)
    do {
      try fm.copyItem(at: src, to: dest)
      return dest.absoluteString
    } catch {
      return nil
    }
  }
}
