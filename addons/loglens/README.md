# LogLens for FeatherPanel 1.5.7 and 1.6.0

Install the .fpa using Admin → Plugins. Open LogLens in a server sidebar. Directory discovery needs file.read and reading a file or loading local rules needs file.read-content. The panel resolves the server, enforces permissions and records file activity. Live mode requests a short-lived console token from the panel and sends it only to the returned WSS endpoint.

## Local diagnostic rules

Under Admin → Plugins → LogLens, edit **Local diagnostic rules**. The setting is shared across servers. Authorized users can see its contents. Never put credentials or user data in rules.

```json
[
  {
    "name": "Spawn region missing",
    "pattern": "Cannot load spawn region",
    "severity": "warning",
    "cause": "The configured spawn region may have moved.",
    "solution": "Compare the configured path with the last known good backup."
  }
]
```

Supply up to 20 objects and 16 KiB total. Patterns are literal text, 4–100 bytes after trimming. Names, causes and solutions are limited to 80, 256 and 512 bytes. Use critical, error, warning or information. Keep each field on one line without angle brackets. The reader rejects the entire list for malformed or duplicate ASCII literals. No regex is evaluated. Use `[]` to reset. The browser scan budget is 12 seconds.

Save a copy before upgrading. The install and update hooks apply missing defaults only. Normal removal leaves settings to FeatherPanel. Select cleanup only if you intend to erase them. Browser storage must be cleared separately.
