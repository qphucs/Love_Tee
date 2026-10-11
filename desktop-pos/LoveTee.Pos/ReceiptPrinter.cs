using System;
using System.Drawing;
using System.Drawing.Drawing2D;
using System.Drawing.Imaging;
using System.Drawing.Printing;
using System.Drawing.Text;
using System.IO;
using System.Linq;

namespace LoveTee.Pos
{
    /** Prints receipts through the Windows driver of the chosen printer: no dialog, paper as long as the receipt. */
    public static class ReceiptPrinter
    {
        private const float ThermalDpi = 203f;

        public static string[] InstalledPrinters() => PrinterSettings.InstalledPrinters.Cast<string>().OrderBy(name => name).ToArray();

        /**
         * Prints copies of the receipt. printToFileDir (support / tests): writes the job to a file in that folder, used with
         * the "Microsoft Print to PDF" printer. Throws InvalidOperationException with a Vietnamese message on errors.
         */
        public static void Print(ReceiptData receipt, AppSettings settings, string printToFileDir)
        {
            if (string.IsNullOrWhiteSpace(settings.PrinterName))
            {
                throw new InvalidOperationException("Chưa chọn máy in hoá đơn. Mở Cài đặt (Ctrl+Shift+S) để chọn máy in.");
            }
            float width = ReceiptRenderer.ContentWidthMm(settings.PaperWidthMm);
            float height = Measure(receipt, width) + 6f;
            int copies = Math.Max(1, settings.Copies);
            int printed = 0;

            using (var document = new PrintDocument())
            {
                document.PrinterSettings.PrinterName = settings.PrinterName;
                if (!document.PrinterSettings.IsValid)
                {
                    throw new InvalidOperationException("Không tìm thấy máy in \"" + settings.PrinterName + "\". Kiểm tra máy in hoặc chọn lại trong Cài đặt.");
                }
                document.DocumentName = "LoveTee " + receipt.InvoiceCode;
                document.PrintController = new StandardPrintController(); // no "Printing page 1" window
                document.DefaultPageSettings.Margins = new Margins(0, 0, 0, 0);
                document.DefaultPageSettings.PaperSize = new PaperSize("LoveTee " + settings.PaperWidthMm + " mm",
                    HundredthsOfInch(settings.PaperWidthMm), HundredthsOfInch(height));
                if (printToFileDir != null)
                {
                    Directory.CreateDirectory(printToFileDir);
                    document.PrinterSettings.PrintToFile = true;
                    document.PrinterSettings.PrintFileName = Path.Combine(printToFileDir, Safe(receipt.InvoiceCode) + "-" + DateTime.Now.ToString("HHmmss") + ".pdf");
                }
                // one page per copy: some thermal drivers ignore PrinterSettings.Copies
                document.PrintPage += (sender, e) =>
                {
                    e.Graphics.PageUnit = GraphicsUnit.Millimeter;
                    e.Graphics.SmoothingMode = SmoothingMode.AntiAlias;
                    ReceiptRenderer.Draw(e.Graphics, receipt, width, true);
                    printed++;
                    e.HasMorePages = printed < copies;
                };
                try
                {
                    document.Print();
                }
                catch (InvalidPrinterException e)
                {
                    throw new InvalidOperationException("Máy in \"" + settings.PrinterName + "\" không sẵn sàng: " + e.Message, e);
                }
                catch (System.ComponentModel.Win32Exception e)
                {
                    throw new InvalidOperationException("Không in được ra \"" + settings.PrinterName + "\": " + e.Message, e);
                }
            }
            Log.Info("Printed " + receipt.InvoiceCode + " x" + copies + " on " + settings.PrinterName);
        }

        /** The receipt as a picture at the resolution of a thermal printer (203 dpi), for checks without printing. */
        public static void RenderPng(ReceiptData receipt, AppSettings settings, string path)
        {
            float width = ReceiptRenderer.ContentWidthMm(settings.PaperWidthMm);
            float height = Measure(receipt, width) + 6f;
            using (var bitmap = new Bitmap(Pixels(width + 4f), Pixels(height)))
            {
                bitmap.SetResolution(ThermalDpi, ThermalDpi);
                using (var g = Graphics.FromImage(bitmap))
                {
                    g.Clear(Color.White);
                    g.PageUnit = GraphicsUnit.Millimeter;
                    g.TextRenderingHint = TextRenderingHint.AntiAliasGridFit;
                    g.TranslateTransform(2f, 2f);
                    ReceiptRenderer.Draw(g, receipt, width, true);
                }
                Directory.CreateDirectory(Path.GetDirectoryName(path));
                bitmap.Save(path, ImageFormat.Png);
            }
        }

        private static float Measure(ReceiptData receipt, float width)
        {
            using (var bitmap = new Bitmap(1, 1))
            {
                bitmap.SetResolution(ThermalDpi, ThermalDpi);
                using (var g = Graphics.FromImage(bitmap))
                {
                    g.PageUnit = GraphicsUnit.Millimeter;
                    return ReceiptRenderer.Draw(g, receipt, width, false);
                }
            }
        }

        private static int HundredthsOfInch(float mm) => (int)Math.Ceiling(mm / 25.4f * 100f);

        private static int Pixels(float mm) => (int)Math.Ceiling(mm / 25.4f * ThermalDpi);

        private static string Safe(string name) =>
            string.Concat((name ?? "hoa-don").Select(c => Path.GetInvalidFileNameChars().Contains(c) ? '_' : c));
    }
}
