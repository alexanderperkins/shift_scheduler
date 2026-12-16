# Event Shift Scheduler: PRD

## Problem
Clubs, campus events, and nonprofits schedule volunteer shifts in spreadsheets and group chats, so shifts go understaffed or volunteers get double-booked.

## Roles
- Organizer: creates events and shifts, assigns volunteers, publishes the schedule
- Volunteer: sees their shifts and hours
- Org admin: manages organizers and the organization

## User stories
1. As an organizer, I can create shifts with a start, end, minimum staff, and maximum staff, so coverage needs are clear.
2. As an organizer, I can see each shift's staffing status (understaffed, covered, overstaffed), so I know where to act.
3. As an organizer, I am warned when a volunteer is double-booked, so no one is scheduled twice at once.
4. As a volunteer, I can see my assigned shifts, so I know when to show up.
5. As an org admin, I can manage who is an organizer, so access stays controlled.
6. As a volunteer, I can sign up for an open shift, and I am blocked if it overlaps a shift I am already on, so I never double-book myself.

## Shift fields
id, eventId, start, end, minStaff, maxStaff, cancelled, assignedVolunteerIds

## Staffing status rules
- understaffed: fewer assigned than minStaff
- covered: at least minStaff and at most maxStaff
- overstaffed: more assigned than maxStaff

## Conflict rules
- Two shifts conflict if they overlap in time for the same volunteer
- Back-to-back shifts (one ends when the next starts) do not conflict
- Cancelled shifts are ignored

## Volunteer signup rules
- Signup is blocked if the shift does not exist or is cancelled
- Signup is blocked once the shift has started (at or after its start time)
- Signup is blocked if the volunteer is already assigned to the shift
- Signup is blocked if the shift is full (assigned is at least maxStaff)
- Signup is blocked if the shift overlaps another non-cancelled shift the volunteer is assigned to, in any event
- Back-to-back shifts do not block signup
- Organizer assignment is not blocked; organizers are warned instead (story 3)

## Volunteer withdraw rules
- A volunteer can withdraw only from a shift they are assigned to
- Withdrawal is blocked once the shift has started (at or after its start time)
- Withdrawal is blocked once the volunteer has checked in to the shift (check-in opens 15 minutes before start); this also stops an organizer from removing them
- Withdrawing from a cancelled shift that has not started is allowed
- Only a volunteer of the shift's org can sign up or withdraw, and only themselves

## Out of scope for HW4
Database, login, and deployment come later in P3.

## Attendance record fields
id, volunteerId, shiftId, checkIn, checkOut, confirmed

## Check-in rules
- A volunteer can check in only to their own assignment, on a shift that is not cancelled
- Check-in opens 15 minutes before the shift starts and closes when it ends (half-open: at the end time it is closed)
- A volunteer has at most one attendance record per shift, so they check in once
- A volunteer can check out only of their own open record, not before its check-in; a late check-out is allowed (hours clamp it)
- An organizer or org admin of the event's org confirms a record, once, and only after check-out
- A volunteer can download a CSV of their own confirmed hours only

## Service hours rules
- Only records an organizer has confirmed, with both a check-in and a check-out, count
- Time counts only inside the shift's window [start, end); early check-ins and late check-outs are clamped
- Records on cancelled shifts, or on unknown shifts, are ignored
- Overlapping or duplicate records for the same volunteer are merged, so time is never counted twice
- A confirmed record counts even if the volunteer is not assigned to the shift
- The total is whole minutes, rounded down once on the total

## Availability rules
- A volunteer sets availability windows: a start and an end in UTC, half-open [start, end)
- A volunteer is available for a shift only if their windows cover the whole shift; a partial overlap or a back-to-back window does not count
- Windows that overlap or touch count as one window; adding one that overlaps or touches stored windows merges them into one
- A volunteer can only read, add and remove their own windows
