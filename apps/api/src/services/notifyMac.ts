import { execFile } from 'node:child_process';

/** A free message on this Mac. The text is passed as an argument, never as script. */
export function notifyMac(text: string, title = 'Trading Lab'): void {
  execFile('/usr/bin/osascript', ['-e', 'on run argv', '-e', 'display notification (item 1 of argv) with title (item 2 of argv)', '-e', 'end run', text.slice(0, 240), title], () => undefined);
}
