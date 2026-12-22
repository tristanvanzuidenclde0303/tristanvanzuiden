import { execFile } from 'node:child_process';

/** A free message on this Mac. The text is passed as an argument, never as script. */
export function notifyMac(text: string): void {
  execFile('/usr/bin/osascript', ['-e', 'on run argv', '-e', 'display notification (item 1 of argv) with title "Trading Lab"', '-e', 'end run', text.slice(0, 240)], () => undefined);
}
