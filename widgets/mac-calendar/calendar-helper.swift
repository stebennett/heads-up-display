// Prints calendars and upcoming events from Mac Calendar as JSON. It only reads.
// Usage: calendar-helper <days ahead> [<JSON list of calendar ids>]   (no list means every calendar)
import EventKit
import Foundation

struct CalendarInfo: Encodable {
  let id, title, account: String
}

struct EventInfo: Encodable {
  let subject, color: String
  let start, end: Double // milliseconds since 1970, as JavaScript uses
  let allDay, cancelled, declined: Bool
}

struct Output: Encodable {
  var access = true
  var calendars: [CalendarInfo] = []
  var events: [EventInfo] = []
}

func finish(_ output: Output) -> Never {
  FileHandle.standardOutput.write(try! JSONEncoder().encode(output))
  exit(0)
}

func hex(_ color: CGColor?) -> String {
  let space = CGColorSpace(name: CGColorSpace.sRGB)!
  guard let rgb = color?.converted(to: space, intent: .defaultIntent, options: nil)?.components, rgb.count >= 3 else { return "#888888" }
  return "#" + rgb.prefix(3).map { String(format: "%02x", Int((min(max($0, 0), 1) * 255).rounded())) }.joined()
}

func describe(_ event: EKEvent) -> EventInfo {
  EventInfo(
    subject: event.title ?? "",
    color: hex(event.calendar.cgColor),
    start: event.startDate.timeIntervalSince1970 * 1000,
    end: event.endDate.timeIntervalSince1970 * 1000,
    allDay: event.isAllDay,
    cancelled: event.status == .canceled,
    declined: event.attendees?.contains { $0.isCurrentUser && $0.participantStatus == .declined } ?? false
  )
}

let arguments = CommandLine.arguments
guard arguments.count >= 2, let daysAhead = Int(arguments[1]) else {
  FileHandle.standardError.write(Data("usage: calendar-helper <days ahead> [<JSON list of calendar ids>]\n".utf8))
  exit(64)
}
let chosen = arguments.count > 2 ? try JSONDecoder().decode([String].self, from: Data(arguments[2].utf8)) : nil

let store = EKEventStore()
if EKEventStore.authorizationStatus(for: .event) == .notDetermined {
  let answered = DispatchSemaphore(value: 0)
  store.requestFullAccessToEvents { _, _ in answered.signal() } // macOS asks the user
  answered.wait()
}
guard EKEventStore.authorizationStatus(for: .event) == .fullAccess else { finish(Output(access: false)) }

let calendars = store.calendars(for: .event)
var output = Output()
output.calendars = calendars.map { CalendarInfo(id: $0.calendarIdentifier, title: $0.title, account: $0.source?.title ?? "") }

let wanted = chosen.map { ids in calendars.filter { ids.contains($0.calendarIdentifier) } } ?? calendars
if !wanted.isEmpty { // EventKit takes an empty list to mean every calendar
  let today = Calendar.current.startOfDay(for: Date())
  let end = Calendar.current.date(byAdding: .day, value: daysAhead + 1, to: today)!
  output.events = store.events(matching: store.predicateForEvents(withStart: today, end: end, calendars: wanted)).map(describe)
}
finish(output)
