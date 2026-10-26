using System;
using System.Drawing;
using System.Linq;
using System.Net.Http;
using System.Threading.Tasks;
using System.Windows.Forms;

namespace LoveTee.Pos
{
    /** Cài đặt (Ctrl+Shift+S): server, receipt printer, full screen and start with Windows. */
    internal sealed class SettingsForm : Form
    {
        private const string NoPrinter = "(chưa chọn)";

        private readonly StartOptions _options;
        private readonly TextBox _server = new TextBox { Width = 330 };
        private readonly Label _serverStatus = new Label { AutoSize = true, MaximumSize = new Size(470, 0) };
        private readonly ComboBox _printer = new ComboBox { DropDownStyle = ComboBoxStyle.DropDownList, Width = 330 };
        private readonly ComboBox _paper = new ComboBox { DropDownStyle = ComboBoxStyle.DropDownList, Width = 120 };
        private readonly NumericUpDown _copies = new NumericUpDown { Minimum = 1, Maximum = 5, Width = 60 };
        private readonly CheckBox _autoPrint = new CheckBox { Text = "Tự in hoá đơn ngay sau khi thanh toán", AutoSize = true };
        private readonly TextBox _footer = new TextBox { Width = 330, MaxLength = 120 };
        private readonly Label _printStatus = new Label { AutoSize = true, MaximumSize = new Size(470, 0) };
        private readonly CheckBox _fullscreen = new CheckBox { Text = "Mở toàn màn hình", AutoSize = true };
        private readonly CheckBox _lockExit = new CheckBox { Text = "Khoá thoát: chỉ thoát bằng Ctrl+Shift+Q (dùng với toàn màn hình)", AutoSize = true };
        private readonly CheckBox _startWithWindows = new CheckBox { Text = "Tự chạy khi đăng nhập Windows", AutoSize = true };

        public AppSettings Result { get; private set; }

        public SettingsForm(AppSettings current, StartOptions options, bool firstRun)
        {
            _options = options;
            Text = firstRun ? "LoveTee POS - Thiết lập lần đầu" : "LoveTee POS - Cài đặt";
            FormBorderStyle = FormBorderStyle.FixedDialog;
            MaximizeBox = false;
            MinimizeBox = false;
            ShowInTaskbar = firstRun;
            StartPosition = FormStartPosition.CenterParent;
            AutoScaleMode = AutoScaleMode.Dpi;
            Font = new Font("Segoe UI", 9.5f);
            AutoSize = true;
            AutoSizeMode = AutoSizeMode.GrowAndShrink;
            Padding = new Padding(16);

            _server.Text = current.ServerBase;
            _printer.Items.Add(NoPrinter);
            _printer.Items.AddRange(ReceiptPrinter.InstalledPrinters().Cast<object>().ToArray());
            _printer.SelectedItem = !string.IsNullOrEmpty(current.PrinterName) && _printer.Items.Contains(current.PrinterName) ? current.PrinterName : NoPrinter;
            _paper.Items.AddRange(new object[] { "80 mm", "58 mm" });
            _paper.SelectedIndex = current.PaperWidthMm == 58 ? 1 : 0;
            _copies.Value = Math.Max(1, Math.Min(5, current.Copies));
            _autoPrint.Checked = current.AutoPrint;
            _footer.Text = current.ReceiptFooter;
            _fullscreen.Checked = current.Fullscreen;
            _lockExit.Checked = current.LockExit;
            _startWithWindows.Checked = current.StartWithWindows;

            var testServer = new Button { Text = "Kiểm tra kết nối", AutoSize = true };
            testServer.Click += async (sender, e) => await TestServerAsync(testServer);
            var testPrint = new Button { Text = "In thử", AutoSize = true };
            testPrint.Click += async (sender, e) => await TestPrintAsync(testPrint);
            var save = new Button { Text = "Lưu", AutoSize = true, DialogResult = DialogResult.None };
            save.Click += (sender, e) => SaveAndClose();
            var cancel = new Button { Text = firstRun ? "Thoát" : "Huỷ", AutoSize = true, DialogResult = DialogResult.Cancel };
            AcceptButton = save;
            CancelButton = cancel;

            var grid = new TableLayoutPanel { ColumnCount = 2, AutoSize = true, Dock = DockStyle.Fill };
            grid.ColumnStyles.Add(new ColumnStyle(SizeType.AutoSize));
            grid.ColumnStyles.Add(new ColumnStyle(SizeType.AutoSize));
            if (firstRun)
            {
                AddWide(grid, new Label
                {
                    Text = "Nhập địa chỉ máy chủ LoveTee (backend) mà máy bán hàng này kết nối tới, ví dụ http://192.168.1.10:8080.",
                    AutoSize = true, MaximumSize = new Size(560, 0), Margin = new Padding(3, 3, 3, 10),
                });
            }
            AddSection(grid, "Máy chủ");
            AddRow(grid, "Địa chỉ máy chủ", Flow(_server, testServer));
            AddRow(grid, "", _serverStatus);
            AddSection(grid, "Hoá đơn");
            AddRow(grid, "Máy in hoá đơn", Flow(_printer, testPrint));
            AddRow(grid, "Khổ giấy", Flow(_paper, new Label { Text = "Số bản in", AutoSize = true, Margin = new Padding(16, 6, 3, 3) }, _copies));
            AddRow(grid, "", _autoPrint);
            AddRow(grid, "Lời chào dự phòng", _footer);
            AddRow(grid, "", new Label
            {
                Text = "Tên, địa chỉ, SĐT và lời chào in trên hoá đơn lấy từ Cài đặt > Thông tin cửa hàng của web quản trị.\n" +
                       "Lời chào dự phòng chỉ dùng khi cửa hàng chưa đặt lời chào.",
                AutoSize = true,
                ForeColor = SystemColors.GrayText,
            });
            AddRow(grid, "", _printStatus);
            AddSection(grid, "Màn hình");
            AddRow(grid, "", _fullscreen);
            AddRow(grid, "", _lockExit);
            AddRow(grid, "", _startWithWindows);
            AddWide(grid, new Label
            {
                Text = "Phím tắt: Ctrl+Shift+S cài đặt · F11 bật/tắt toàn màn hình · F5 tải lại · Ctrl+Shift+Q thoát",
                AutoSize = true, ForeColor = Color.DimGray, Margin = new Padding(3, 12, 3, 3),
            });
            AddWide(grid, Flow(save, cancel));

            Controls.Add(grid);
        }

        private AppSettings ReadForm() => new AppSettings
        {
            ServerUrl = _server.Text.Trim().TrimEnd('/'),
            PrinterName = NoPrinter.Equals(_printer.SelectedItem) ? null : _printer.SelectedItem as string,
            PaperWidthMm = _paper.SelectedIndex == 1 ? 58 : 80,
            Copies = (int)_copies.Value,
            AutoPrint = _autoPrint.Checked,
            ReceiptFooter = _footer.Text.Trim(),
            Fullscreen = _fullscreen.Checked,
            LockExit = _lockExit.Checked,
            StartWithWindows = _startWithWindows.Checked,
        };

        private void SaveAndClose()
        {
            string error = AppSettings.ValidateServerUrl(_server.Text);
            if (error != null)
            {
                Show(_serverStatus, error, false);
                _server.Focus();
                return;
            }
            Result = ReadForm();
            DialogResult = DialogResult.OK;
            Close();
        }

        /** GET /api/v2/categories is public: any answer from the backend proves the address. */
        private async Task TestServerAsync(Button button)
        {
            string error = AppSettings.ValidateServerUrl(_server.Text);
            if (error != null)
            {
                Show(_serverStatus, error, false);
                return;
            }
            button.Enabled = false;
            Show(_serverStatus, "Đang kiểm tra...", true);
            string url = _server.Text.Trim().TrimEnd('/') + "/api/v2/categories";
            try
            {
                using (var http = new HttpClient { Timeout = TimeSpan.FromSeconds(8) })
                using (var response = await http.GetAsync(url))
                {
                    Show(_serverStatus, response.IsSuccessStatusCode
                        ? "Kết nối được máy chủ."
                        : "Máy chủ trả lời mã " + (int)response.StatusCode + ". Kiểm tra lại địa chỉ (có đúng backend LoveTee?).", response.IsSuccessStatusCode);
                }
            }
            catch (Exception e)
            {
                Show(_serverStatus, "Không kết nối được: " + (e.InnerException?.Message ?? e.Message), false);
            }
            finally
            {
                button.Enabled = true;
            }
        }

        private async Task TestPrintAsync(Button button)
        {
            AppSettings settings = ReadForm();
            button.Enabled = false;
            Show(_printStatus, "Đang in thử...", true);
            try
            {
                // the sample shows the shop information of the server being set up (name, address, thank-you line)
                StoreInfo shop = await StoreInfo.LoadAsync(settings.ServerBase);
                await MainForm.RunOnStaThread(() => ReceiptPrinter.Print(ReceiptData.Sample(shop, settings.ReceiptFooter), settings, _options.PrintToFileDir));
                Show(_printStatus, "Đã gửi bản in thử ra " + settings.PrinterName + ".", true);
            }
            catch (Exception e)
            {
                Show(_printStatus, e.Message, false);
            }
            finally
            {
                button.Enabled = true;
            }
        }

        private static void Show(Label label, string text, bool ok)
        {
            label.Text = text;
            label.ForeColor = ok ? Color.SeaGreen : Color.Firebrick;
        }

        private static FlowLayoutPanel Flow(params Control[] controls)
        {
            var flow = new FlowLayoutPanel { AutoSize = true, WrapContents = false, Margin = new Padding(0) };
            flow.Controls.AddRange(controls);
            return flow;
        }

        private static void AddSection(TableLayoutPanel grid, string title) =>
            AddWide(grid, new Label { Text = title, AutoSize = true, Font = new Font("Segoe UI", 10.5f, FontStyle.Bold), Margin = new Padding(3, 12, 3, 4) });

        private static void AddRow(TableLayoutPanel grid, string label, Control control)
        {
            grid.Controls.Add(new Label { Text = label, AutoSize = true, Margin = new Padding(3, 7, 12, 3) });
            grid.Controls.Add(control);
        }

        private static void AddWide(TableLayoutPanel grid, Control control)
        {
            grid.Controls.Add(control);
            grid.SetColumnSpan(control, 2);
        }
    }
}
