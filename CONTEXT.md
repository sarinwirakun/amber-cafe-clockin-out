# Amber Café Time Clock

How Amber Café records when Employees start and finish work, so the Owner can see who worked when.

## Language

**Employee**:
A person on the café's staff who records their working time.
_Avoid_: Staff member, user, worker

**Owner**:
The person who reviews time records and corrects mistakes in them. Not an Employee.
_Avoid_: Admin, manager, boss

**Clock Event**:
A single record that one Employee clocked in or clocked out at a specific moment. Every Clock Event is exactly one of: Clock-in or Clock-out.
_Avoid_: Punch, scan, check-in, log entry

**Clock-in**:
The Clock Event marking the start of an Employee's working time. The Employee chooses it on purpose; it is never inferred.
_Avoid_: Check-in, start

**Clock-out**:
The Clock Event marking the end of an Employee's working time. The Employee chooses it on purpose; it is never inferred.
_Avoid_: Check-out, finish

**Shift**:
One Clock-in paired with the Clock-out that follows it, for the same Employee on the same day. Shifts never cross midnight.
_Avoid_: Session, attendance

**Open Shift**:
A Shift that has a Clock-in but no Clock-out yet. An Open Shift left at the end of the day is flagged for the Owner; it is never closed automatically.
_Avoid_: Missing punch, incomplete shift

**Café QR**:
The single printed QR code at the café that an Employee scans to start recording a Clock Event.
_Avoid_: Clock QR, check-in code

**Presence Check**:
The test that an Employee is physically at the café when recording a Clock Event, made from their phone's location (within 100 m) and the café's internet connection.
_Avoid_: Distance check, geofence

**Flag**:
A mark on a Clock Event saying a Presence Check failed. A Flagged Clock Event still counts; the Owner decides whether to correct it.
_Avoid_: Warning, error, rejected

**Setup Link**:
A personal link the Owner gives one Employee once, which ties that Employee's phone to them.
_Avoid_: Invite, login link, token

**Correction**:
A record added by the Owner that adds to or overrides a Clock Event, with a reason. Clock Events are never edited or deleted; Corrections sit beside them.
_Avoid_: Edit, adjustment, fix
