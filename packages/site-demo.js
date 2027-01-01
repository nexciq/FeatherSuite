// Runs only inside the isolated demo. The actual component owns all analysis.
const paste = document.getElementById("paste");
const scan = document.getElementById("scan");
if (paste && scan && !paste.value) {
  paste.value = [
    "Starting Minecraft server version 1.21.4",
    "java.lang.OutOfMemoryError: Java heap space",
    "Stopping server",
  ].join("\n");
  scan.click();
}
