using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.Drawing;
using System.IO;
using System.Threading;
using System.Threading.Tasks;
using System.Web.Script.Serialization;
using System.Windows.Forms;
using Microsoft.Web.WebView2.Core;
using Microsoft.Web.WebView2.WinForms;

namespace LoveTee.Pos
{
    /** The POS window: the web counter screen in WebView2, plus printing, settings, full screen and the exit lock. */
    internal sealed class MainForm : Form
    {
        // Keys handled inside the page (the WebView has the focus): Ctrl+Shift+S settings, Ctrl+Shift+Q exit,
        // F11 full screen, F5 reload. Sent to the window with chrome.webview.postMessage.
        private const string ShortcutScript = @"
(function () {
  window.addEventListener('keydown', function (event) {
    var key = (event.key || '').toLowerCase();
    var send = function (type) { event.preventDefault(); event.stopPropagation(); window.chrome.webview.postMessage({ type: type }); };
    if (event.ctrlKey && event.shiftKey && key === 's') send('open-settings');
    else if (event.ctrlKey && event.shiftKey && key === 'q') send('exit');
    else if (key === 'f11') send('toggle-fullscreen');
    else if (key === 'f5') { event.preventDefault(); location.reload(); }
  }, true);
})();";

        private readonly StartOptions _options;
        private readonly WebView2 _web = new WebView2 { Dock = DockStyle.Fill };
        private readonly JavaScriptSerializer _json = new JavaScriptSerializer { MaxJsonLength = int.MaxValue };
        private AppSettings _settings;
        private WebAppHost _host;
        private string _configScriptId;
        private bool _fullscreen;
        private bool _allowClose;

        public MainForm(StartOptions options)
        {
            _options = options;
            _settings = AppSettings.Load(options.ProfileDir);
            Icon = LoadIcon();
            MinimumSize = new Size(1024, 640);
            Size = new Size(1366, 820);
            StartPosition = FormStartPosition.CenterScreen;
            WindowState = FormWindowState.Maximized;
            BackColor = Color.White;
            UpdateTitle();
            Controls.Add(_web);
            Shown += async (sender, e) => await StartAsync();
            FormClosing += OnFormClosing;
        }

        private string StartUrl => (_options.DevUrl ?? WebAppHost.Origin) + "/staff/pos";

        private async Task StartAsync()
        {
            if (!AppSettings.Exists(_options.ProfileDir) && AppSettings.MachineServerUrl() == null && !ShowSettings(firstRun: true))
            {
                ExitNow();
                return;
            }
            if (_settings.Fullscreen)
            {
                SetFullscreen(true);
            }
            try
            {
                var environmentOptions = new CoreWebView2EnvironmentOptions();
                if (_options.Dev && _options.CdpPort.HasValue)
                {
                    environmentOptions.AdditionalBrowserArguments = "--remote-debugging-port=" + _options.CdpPort.Value;
                }
                var environment = await CoreWebView2Environment.CreateAsync(null, Path.Combine(_options.ProfileDir, "WebView2"), environmentOptions);
                await _web.EnsureCoreWebView2Async(environment);
                _host = new WebAppHost(environment, _options.WebRoot, () => _settings.ServerBase);
                if (_options.DevUrl == null && !_host.HasFrontend)
                {
                    MessageBox.Show(this, "Không tìm thấy giao diện POS trong " + _options.WebRoot + ". Hãy cài lại LoveTee POS.",
                        "LoveTee POS", MessageBoxButtons.OK, MessageBoxIcon.Error);
                    ExitNow();
                    return;
                }
                await ConfigureAsync(_web.CoreWebView2);
                _web.CoreWebView2.Navigate(StartUrl);
                // shop information for receipts printed while the server is briefly unreachable
                _ = StoreInfo.LoadAsync(_settings.ServerBase);
            }
            catch (WebView2RuntimeNotFoundException)
            {
                MessageBox.Show(this,
                    "Máy này chưa có Microsoft Edge WebView2 Runtime (có sẵn trên Windows 11).\n\n" +
                    "Tải bản \"Evergreen Bootstrapper\" tại https://developer.microsoft.com/microsoft-edge/webview2/ rồi mở lại LoveTee POS.",
                    "LoveTee POS", MessageBoxButtons.OK, MessageBoxIcon.Error);
                ExitNow();
            }
            catch (Exception e)
            {
                Log.Error("start WebView2", e);
                MessageBox.Show(this, "Không khởi động được màn hình bán hàng: " + e.Message, "LoveTee POS", MessageBoxButtons.OK, MessageBoxIcon.Error);
                ExitNow();
            }
        }

        private async Task ConfigureAsync(CoreWebView2 core)
        {
            core.Settings.IsStatusBarEnabled = false;
            core.Settings.IsZoomControlEnabled = false;
            core.Settings.IsPasswordAutosaveEnabled = false;
            core.Settings.IsGeneralAutofillEnabled = false;
            core.Settings.AreDevToolsEnabled = _options.Dev;
            core.Settings.AreDefaultContextMenusEnabled = _options.Dev;
            core.Settings.AreBrowserAcceleratorKeysEnabled = _options.Dev;

            core.AddWebResourceRequestedFilter(WebAppHost.Origin + "/*", CoreWebView2WebResourceContext.All);
            core.WebResourceRequested += _host.OnWebResourceRequested;
            core.WebMessageReceived += OnWebMessage;
            core.NavigationStarting += (sender, e) =>
            {
                if (!IsAppUrl(e.Uri))
                {
                    e.Cancel = true;
                    OpenInBrowser(e.Uri);
                }
            };
            core.NewWindowRequested += (sender, e) =>
            {
                e.Handled = true;
                OpenInBrowser(e.Uri);
            };
            _configScriptId = await core.AddScriptToExecuteOnDocumentCreatedAsync(ConfigScript());
        }

        // ------------------------------------------------------------------ page <-> window

        /** window.__LOVETEE_CONFIG__ of the frontend (services/apiClient.js, services/desktop.js) and the shortcuts. */
        private string ConfigScript()
        {
            var config = new Dictionary<string, object>
            {
                // the page calls its own origin; WebAppHost forwards /api to the server of the settings
                ["apiBaseUrl"] = _options.DevUrl == null ? WebAppHost.Origin + "/api/v1" : null,
                ["desktop"] = DesktopInfo(),
            };
            return "window.__LOVETEE_CONFIG__ = " + _json.Serialize(config) + ";" + ShortcutScript;
        }

        private Dictionary<string, object> DesktopInfo() => new Dictionary<string, object>
        {
            ["version"] = Application.ProductVersion,
            ["server"] = _settings.ServerBase,
            ["printerName"] = _settings.PrinterName,
            ["paperWidthMm"] = _settings.PaperWidthMm,
            ["autoPrint"] = _settings.AutoPrint,
        };

        private void OnWebMessage(object sender, CoreWebView2WebMessageReceivedEventArgs e)
        {
            if (!IsAppUrl(e.Source))
            {
                return;
            }
            IDictionary<string, object> message;
            try
            {
                message = _json.DeserializeObject(e.WebMessageAsJson) as IDictionary<string, object>;
            }
            catch (Exception error)
            {
                Log.Error("web message", error);
                return;
            }
            string type = message != null && message.TryGetValue("type", out object value) ? value as string : null;
            switch (type)
            {
                case "print-receipt":
                    PrintReceipt(message);
                    break;
                case "open-settings":
                    BeginInvoke(new Action(() => ShowSettings(firstRun: false)));
                    break;
                case "exit":
                    BeginInvoke(new Action(ConfirmExit));
                    break;
                case "toggle-fullscreen":
                    if (!_settings.LockExit)
                    {
                        SetFullscreen(!_fullscreen);
                    }
                    break;
            }
        }

        private async void PrintReceipt(IDictionary<string, object> message)
        {
            message.TryGetValue("id", out object id);
            string reason = message.TryGetValue("reason", out object value) ? value as string : "manual";
            if (reason == "paid" && !_settings.AutoPrint)
            {
                ReplyPrint(id, true, true, null);
                return;
            }
            ReceiptData receipt;
            try
            {
                message.TryGetValue("detail", out object detail);
                receipt = ReceiptData.FromInvoiceDetail(detail as IDictionary<string, object>, _settings.ReceiptFooter);
            }
            catch (Exception error)
            {
                Log.Error("read receipt", error);
                ReplyPrint(id, false, false, "Không đọc được dữ liệu hoá đơn để in");
                return;
            }
            AppSettings settings = _settings;
            try
            {
                await RunOnStaThread(() => ReceiptPrinter.Print(receipt, settings, _options.PrintToFileDir));
                ReplyPrint(id, true, false, "Đã in hoá đơn " + receipt.InvoiceCode + " ra " + settings.PrinterName);
            }
            catch (InvalidOperationException error)
            {
                ReplyPrint(id, false, false, error.Message);
            }
            catch (Exception error)
            {
                Log.Error("print " + receipt.InvoiceCode, error);
                ReplyPrint(id, false, false, "Không in được hoá đơn: " + error.Message);
            }
        }

        private void ReplyPrint(object id, bool ok, bool skipped, string text)
        {
            _web.CoreWebView2?.PostWebMessageAsJson(_json.Serialize(new Dictionary<string, object>
            {
                ["type"] = "print-result",
                ["id"] = id,
                ["ok"] = ok,
                ["skipped"] = skipped,
                ["message"] = text,
            }));
        }

        /** Printer drivers expect a single-threaded apartment; the window stays responsive meanwhile. */
        internal static Task RunOnStaThread(Action action)
        {
            var done = new TaskCompletionSource<bool>();
            var thread = new Thread(() =>
            {
                try
                {
                    action();
                    done.SetResult(true);
                }
                catch (Exception error)
                {
                    done.SetException(error);
                }
            });
            thread.SetApartmentState(ApartmentState.STA);
            thread.IsBackground = true;
            thread.Start();
            return done.Task;
        }

        // ------------------------------------------------------------------ settings, full screen, exit

        private bool ShowSettings(bool firstRun)
        {
            TopMost = false; // the dialog must stay above the window
            try
            {
                using (var dialog = new SettingsForm(_settings, _options, firstRun))
                {
                    if (dialog.ShowDialog(this) != DialogResult.OK)
                    {
                        return false;
                    }
                    bool serverChanged = !string.Equals(dialog.Result.ServerBase, _settings.ServerBase, StringComparison.OrdinalIgnoreCase);
                    _settings = dialog.Result;
                    try
                    {
                        _settings.Save(_options.ProfileDir);
                    }
                    catch (Exception error)
                    {
                        Log.Error("save settings", error);
                        MessageBox.Show(this, "Không lưu được cài đặt: " + error.Message, "LoveTee POS", MessageBoxButtons.OK, MessageBoxIcon.Warning);
                    }
                    ApplySettings(serverChanged);
                    return true;
                }
            }
            finally
            {
                TopMost = _fullscreen && _settings.LockExit;
            }
        }

        private async void ApplySettings(bool serverChanged)
        {
            UpdateTitle();
            SetFullscreen(_settings.Fullscreen);
            CoreWebView2 core = _web.CoreWebView2;
            if (core == null)
            {
                return;
            }
            if (_configScriptId != null)
            {
                core.RemoveScriptToExecuteOnDocumentCreated(_configScriptId);
            }
            _configScriptId = await core.AddScriptToExecuteOnDocumentCreatedAsync(ConfigScript());
            core.PostWebMessageAsJson(_json.Serialize(new Dictionary<string, object> { ["type"] = "config", ["desktop"] = DesktopInfo() }));
            if (serverChanged)
            {
                _ = StoreInfo.LoadAsync(_settings.ServerBase);
                // another server: the session of the old one is not valid there, the page asks to sign in again
                core.Navigate(StartUrl);
            }
        }

        private void SetFullscreen(bool on)
        {
            if (on == _fullscreen)
            {
                return;
            }
            _fullscreen = on;
            SuspendLayout();
            if (on)
            {
                // a borderless window maximized from the normal state also covers the taskbar
                WindowState = FormWindowState.Normal;
                FormBorderStyle = FormBorderStyle.None;
                WindowState = FormWindowState.Maximized;
                TopMost = _settings.LockExit;
            }
            else
            {
                TopMost = false;
                FormBorderStyle = FormBorderStyle.Sizable;
                WindowState = FormWindowState.Normal;
                WindowState = FormWindowState.Maximized;
            }
            ResumeLayout();
        }

        private void OnFormClosing(object sender, FormClosingEventArgs e)
        {
            if (_allowClose || e.CloseReason != CloseReason.UserClosing)
            {
                return; // Windows shutdown, Task Manager, our own exit
            }
            e.Cancel = true;
            if (_settings.LockExit)
            {
                BeginInvoke(new Action(() => MessageBox.Show(this, "Đang khoá thoát. Bấm Ctrl+Shift+Q để thoát LoveTee POS.",
                    "LoveTee POS", MessageBoxButtons.OK, MessageBoxIcon.Information)));
            }
            else
            {
                BeginInvoke(new Action(ConfirmExit));
            }
        }

        private void ConfirmExit()
        {
            if (MessageBox.Show(this, "Thoát LoveTee POS? Đơn đang bán dở chưa thanh toán sẽ mất.", "LoveTee POS",
                    MessageBoxButtons.YesNo, MessageBoxIcon.Question, MessageBoxDefaultButton.Button2) == DialogResult.Yes)
            {
                ExitNow();
            }
        }

        private void ExitNow()
        {
            _allowClose = true;
            Close();
        }

        // ------------------------------------------------------------------ helpers

        private bool IsAppUrl(string url)
        {
            if (string.IsNullOrEmpty(url) || url == "about:blank")
            {
                return true;
            }
            return url.StartsWith(WebAppHost.Origin + "/", StringComparison.OrdinalIgnoreCase)
                   || url.Equals(WebAppHost.Origin, StringComparison.OrdinalIgnoreCase)
                   || (_options.DevUrl != null && url.StartsWith(_options.DevUrl, StringComparison.OrdinalIgnoreCase));
        }

        private static void OpenInBrowser(string url)
        {
            if (Uri.TryCreate(url, UriKind.Absolute, out Uri uri) && (uri.Scheme == Uri.UriSchemeHttp || uri.Scheme == Uri.UriSchemeHttps))
            {
                try
                {
                    Process.Start(new ProcessStartInfo(uri.AbsoluteUri) { UseShellExecute = true });
                }
                catch (Exception error)
                {
                    Log.Error("open " + url, error);
                }
            }
        }

        private void UpdateTitle() => Text = "LoveTee POS · " + _settings.ServerBase;

        private static Icon LoadIcon()
        {
            using (Stream stream = typeof(MainForm).Assembly.GetManifestResourceStream("LoveTee.Pos.lovetee.ico"))
            {
                return stream == null ? null : new Icon(stream);
            }
        }
    }
}
