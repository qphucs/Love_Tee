using System;
using System.IO;
using System.Text;
using System.Web.Script.Serialization;
using System.Windows.Forms;
using Microsoft.Win32;

namespace LoveTee.Pos
{
    /** Settings of one Windows user, saved as settings.json in the profile folder. */
    public sealed class AppSettings
    {
        public const string DefaultServerUrl = "http://localhost:8080";
        private const string RunKey = @"Software\Microsoft\Windows\CurrentVersion\Run";
        private const string RunValue = "LoveTee POS";

        /** Backend address, e.g. http://192.168.1.10:8080 (without /api). */
        public string ServerUrl { get; set; }

        /** Windows printer of the receipts; empty = not chosen yet. */
        public string PrinterName { get; set; }

        /** Roll width: 80 or 58. */
        public int PaperWidthMm { get; set; } = 80;

        /** Print the receipt as soon as a sale is paid. */
        public bool AutoPrint { get; set; } = true;

        public int Copies { get; set; } = 1;

        public string ReceiptFooter { get; set; } = "Cảm ơn quý khách! Hẹn gặp lại";

        /** Open in full screen (F11 switches). */
        public bool Fullscreen { get; set; }

        /** Closing only with Ctrl+Shift+Q (the close button and Alt+F4 are ignored). */
        public bool LockExit { get; set; }

        /** Start when the Windows user signs in. */
        public bool StartWithWindows { get; set; }

        [ScriptIgnore]
        public string ServerBase => (ServerUrl ?? DefaultServerUrl).Trim().TrimEnd('/');

        public static string FilePath(string profileDir) => Path.Combine(profileDir, "settings.json");

        public static bool Exists(string profileDir) => File.Exists(FilePath(profileDir));

        public static AppSettings Load(string profileDir)
        {
            AppSettings settings = null;
            try
            {
                if (Exists(profileDir))
                {
                    settings = new JavaScriptSerializer().Deserialize<AppSettings>(File.ReadAllText(FilePath(profileDir), Encoding.UTF8));
                }
            }
            catch (Exception e)
            {
                Log.Error("read settings", e);
            }
            settings = settings ?? new AppSettings();
            if (string.IsNullOrWhiteSpace(settings.ServerUrl))
            {
                settings.ServerUrl = MachineServerUrl() ?? DefaultServerUrl;
            }
            if (settings.PaperWidthMm != 58)
            {
                settings.PaperWidthMm = 80;
            }
            settings.Copies = Math.Max(1, Math.Min(settings.Copies, 5));
            return settings;
        }

        public void Save(string profileDir)
        {
            Directory.CreateDirectory(profileDir);
            File.WriteAllText(FilePath(profileDir), new JavaScriptSerializer().Serialize(this), new UTF8Encoding(false));
            ApplyStartWithWindows();
        }

        /** Server address given to the installer (msiexec ... SERVER_URL=http://...), shared by every user of the PC. */
        public static string MachineServerUrl()
        {
            try
            {
                using (var hklm = RegistryKey.OpenBaseKey(RegistryHive.LocalMachine, RegistryView.Registry64))
                using (var key = hklm.OpenSubKey(@"SOFTWARE\LoveTee\POS"))
                {
                    string value = key?.GetValue("ServerUrl") as string;
                    return string.IsNullOrWhiteSpace(value) ? null : value.Trim();
                }
            }
            catch (Exception e)
            {
                Log.Error("read machine settings", e);
                return null;
            }
        }

        /** Checks an address typed in the settings; returns the error text or null. */
        public static string ValidateServerUrl(string value)
        {
            if (!Uri.TryCreate((value ?? "").Trim(), UriKind.Absolute, out Uri uri)
                || (uri.Scheme != Uri.UriSchemeHttp && uri.Scheme != Uri.UriSchemeHttps))
            {
                return "Địa chỉ máy chủ phải có dạng http://tên-máy:8080";
            }
            if (uri.AbsolutePath.TrimEnd('/').Length > 0)
            {
                return "Chỉ nhập địa chỉ máy chủ, không kèm đường dẫn (bỏ phần /api...)";
            }
            return null;
        }

        private void ApplyStartWithWindows()
        {
            try
            {
                using (var key = Registry.CurrentUser.CreateSubKey(RunKey))
                {
                    if (StartWithWindows)
                    {
                        key.SetValue(RunValue, "\"" + Application.ExecutablePath + "\"");
                    }
                    else if (key.GetValue(RunValue) != null)
                    {
                        key.DeleteValue(RunValue);
                    }
                }
            }
            catch (Exception e)
            {
                Log.Error("start with Windows", e);
            }
        }
    }
}
