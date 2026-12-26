using System;
using System.IO;
using System.IO.Compression;
using System.Reflection;
using System.Security.Cryptography;
using System.Windows.Forms;

[assembly: AssemblyVersion("0.12.0.0")]
[assembly: AssemblyProduct("EspVex")]
[assembly: AssemblyDescription("EspVex Windows x64 portable installer")]
static class Setup {
    [STAThread]
    static int Main(string[] args) {
        bool interactive = args.Length == 0;
        try {
            if (args.Length > 1 || !Environment.Is64BitOperatingSystem)
                throw new ArgumentException("Usage on Windows x64: EspVex-Setup.exe [new-directory]");
            string target;
            if (interactive) {
                using (var picker = new FolderBrowserDialog()) {
                    picker.Description = "Choose a parent folder for EspVex 0.12.0";
                    if (picker.ShowDialog() != DialogResult.OK) return 2;
                    target = Path.Combine(picker.SelectedPath, "EspVex-0.12.0");
                }
            } else target = Path.GetFullPath(args[0]);
            if (File.Exists(target) || Directory.Exists(target))
                throw new IOException("Destination exists. Choose a new directory to preserve your projects.");
            var assembly = Assembly.GetExecutingAssembly();
            using (var stream = assembly.GetManifestResourceStream("payload.zip"))
            using (var digest = new StreamReader(assembly.GetManifestResourceStream("payload.sha256")))
            using (var hash = SHA256.Create()) {
                var value = BitConverter.ToString(hash.ComputeHash(stream)).Replace("-", "");
                if (value != digest.ReadToEnd().Trim()) throw new InvalidDataException("Payload checksum mismatch");
                stream.Position = 0;
                using (var archive = new ZipArchive(stream, ZipArchiveMode.Read)) {
                    var parent = Path.GetDirectoryName(target);
                    var staging = Path.Combine(parent, ".espvex-" + Guid.NewGuid().ToString("N"));
                    Directory.CreateDirectory(staging);
                    try {
                        foreach (var entry in archive.Entries) {
                            var key = entry.FullName.Replace('\\', '/');
                            if (!key.StartsWith("EspVex/", StringComparison.Ordinal) || key.Contains("..") || key.Contains(":"))
                                throw new InvalidDataException("Unexpected entry");
                            if (key.EndsWith("/")) continue;
                            var file = Path.GetFullPath(Path.Combine(staging, key.Substring(7)));
                            if (!file.StartsWith(staging + Path.DirectorySeparatorChar, StringComparison.OrdinalIgnoreCase))
                                throw new InvalidDataException("Invalid path");
                            Directory.CreateDirectory(Path.GetDirectoryName(file));
                            entry.ExtractToFile(file);
                        }
                        if (!File.Exists(Path.Combine(staging, "EspVex.cmd"))) throw new InvalidDataException("Missing entry point");
                        Directory.Move(staging, target);
                    } finally {
                        if (Directory.Exists(staging)) Directory.Delete(staging, true);
                    }
                }
            }
            string message = "Installed. Run " + Path.Combine(target, "EspVex.cmd") + "\nhttp://127.0.0.1:42892/studio";
            if (interactive) MessageBox.Show(message, "EspVex");
            Console.WriteLine(message);
            return 0;
        } catch (Exception e) {
            if (interactive) MessageBox.Show(e.Message, "EspVex");
            Console.Error.WriteLine(e.Message);
            return 1;
        }
    }
}
