/** The IANA time zone the device's clock is set to (it changes when the phone lands abroad). */
export function getDeviceTimeZone(): string {
  return Intl.DateTimeFormat().resolvedOptions().timeZone;
}
