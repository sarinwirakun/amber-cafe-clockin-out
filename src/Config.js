/**
 * Shared constants: tab names, column headers, default settings.
 * Vocabulary follows CONTEXT.md (Clock Event, Shift, Open Shift, Flag, Correction...).
 */

const SHEET = {
  EMPLOYEES: 'Employees',
  EVENTS: 'ClockEvents',
  CORRECTIONS: 'Corrections',
  SHIFTS: 'Shifts',
  WEEKLY: 'Weekly Summary',
  SETTINGS: 'Settings',
};

const HEADERS = {
  Employees: [
    'Employee ID', 'Name', 'Status', 'Setup Link', 'Link Created At',
    'Phone Registered At', 'Setup Code (hidden)', 'Device Token (hidden)',
  ],
  ClockEvents: [
    'Event ID', 'Timestamp', 'Date', 'Time', 'Employee ID', 'Name', 'Type',
    'Flag', 'Distance (m)', 'GPS Accuracy (m)', 'Network IP', 'Device',
  ],
  Corrections: [
    'Action', 'Employee ID', 'Date', 'Time', 'Event ID', 'Reason', 'Entered At', 'Check',
  ],
  Shifts: ['Date', 'Employee ID', 'Name', 'Clock-in', 'Clock-out', 'Hours', 'Status', 'Flags'],
  'Weekly Summary': [
    'Week Starting (Mon)', 'Employee ID', 'Name', 'Complete Shifts', 'Hours',
    'Shifts Needing Correction', 'Flagged Clock Events',
  ],
  Settings: ['Setting', 'Value', 'Notes'],
};

const DEFAULT_SETTINGS = [
  ['CAFE_LAT', 14.4730087, 'Café latitude (from the Google Maps pin).'],
  ['CAFE_LNG', 100.0980575, 'Café longitude (from the Google Maps pin).'],
  ['MAX_DISTANCE_M', 100, 'Clock Events further than this from the café are Flagged.'],
  ['MAX_GPS_ACCURACY_M', 100, 'Clock Events whose GPS is less sure than ± this are Flagged.'],
  ['CAFE_IPS', '', 'Café Wi-Fi public IP address(es), comma-separated. Leave empty to skip the Wi-Fi check. See README.'],
  ['WEB_APP_URL', '', 'Paste the Web app URL here after you deploy (ends in /exec).'],
];

const EMPLOYEE_STATUS = { ACTIVE: 'Active', INACTIVE: 'Inactive' };

/** Clock Event type: internal code -> label shown in the sheet. */
const TYPE_LABEL = { IN: 'Clock-in', OUT: 'Clock-out' };

const ACTION = {
  ADD_IN: 'Add Clock-in',
  ADD_OUT: 'Add Clock-out',
  VOID: 'Void Clock Event',
};

const SHIFT_STATUS = {
  COMPLETE: 'Complete',
  IN_PROGRESS: 'In progress',
  OPEN: 'Open Shift: needs Clock-out',
  TWO_INS: 'Needs Correction: two Clock-ins in a row',
  OUT_WITHOUT_IN: 'Needs Correction: Clock-out without Clock-in',
};
