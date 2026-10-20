using System;
using System.IO;
using System.Security.Cryptography;
using System.Text;
using System.Threading;
using System.Windows.Forms;

namespace LoveTee.Pos
{
    internal static class Program
    {
        [STAThread]
        private static int Main(string[] args)
        {
            StartOptions options;
            try
            {
                options = StartOptions.Parse(args);
            }
            catch (ArgumentException e)
            {
                MessageBox.Show(e.Message + Environment.NewLine + Environment.NewLine + StartOptions.Usage, "LoveTee POS");
                return 2;
            }
            Directory.CreateDirectory(options.ProfileDir);
            Log.Init(Path.Combine(options.ProfileDir, "logs"));

            if (options.RenderReceiptJson != null)
            {
                return RenderReceipt(options);
            }

            // one window per profile: a second start brings nothing but a message
            using (var mutex = new Mutex(true, "Local\\LoveTee.Pos." + Hash(options.ProfileDir), out bool first))
            {
                if (!first)
                {
                    MessageBox.Show("LoveTee POS đang mở trên máy này.", "LoveTee POS", MessageBoxButtons.OK, MessageBoxIcon.Information);
                    return 0;
                }
                Application.EnableVisualStyles();
                Application.SetCompatibleTextRenderingDefault(false);
                Application.ThreadException += (sender, e) => Log.Error("UI thread", e.Exception);
                AppDomain.CurrentDomain.UnhandledException += (sender, e) => Log.Error("Unhandled", e.ExceptionObject as Exception);
                Log.Info("Start " + Application.ProductVersion + ", profile " + options.ProfileDir);
                Application.Run(new MainForm(options));
            }
            return 0;
        }

        /** --render-receipt invoice.json out.png [--paper 58]: draws a receipt to a picture (layout checks, no printer). */
        private static int RenderReceipt(StartOptions options)
        {
            try
            {
                var settings = AppSettings.Load(options.ProfileDir);
                if (options.PaperWidthMm.HasValue)
                {
                    settings.PaperWidthMm = options.PaperWidthMm.Value;
                }
                var receipt = options.RenderReceiptJson == "sample"
                    ? ReceiptData.Sample(StoreInfo.LoadAsync(settings.ServerBase).GetAwaiter().GetResult(), settings.ReceiptFooter)
                    : ReceiptData.FromInvoiceJson(File.ReadAllText(options.RenderReceiptJson, Encoding.UTF8), settings.ReceiptFooter);
                ReceiptPrinter.RenderPng(receipt, settings, options.RenderReceiptPng);
                return 0;
            }
            catch (Exception e)
            {
                Log.Error("render receipt", e);
                Console.Error.WriteLine(e.Message);
                return 1;
            }
        }

        private static string Hash(string text)
        {
            using (var sha = SHA1.Create())
            {
                byte[] bytes = sha.ComputeHash(Encoding.UTF8.GetBytes(text.ToLowerInvariant()));
                return BitConverter.ToString(bytes, 0, 8).Replace("-", "");
            }
        }
    }
}
