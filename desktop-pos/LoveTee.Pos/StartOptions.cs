using System;
using System.IO;

namespace LoveTee.Pos
{
    /** Command line of LoveTee.Pos.exe. A normal start needs none; the others are for support and development. */
    internal sealed class StartOptions
    {
        public const string Usage =
            "LoveTee.Pos.exe [--profile <thư mục>] [--web-root <thư mục>] [--dev] [--dev-url <url>] [--cdp-port <cổng>]\n" +
            "                [--print-to-file <thư mục>] [--render-receipt <invoice.json|sample> <out.png> [--paper 58|80]]";

        /** Settings, logs and the WebView2 data (login is remembered there). Default %AppData%\LoveTee\POS. */
        public string ProfileDir { get; private set; }

        /** The built web frontend. Default: wwwroot next to the exe. */
        public string WebRoot { get; private set; }

        /** Developer mode: DevTools, context menu and browser shortcuts. */
        public bool Dev { get; private set; }

        /** Load a running frontend (e.g. http://localhost:3000) instead of wwwroot; it calls its own API address. */
        public string DevUrl { get; private set; }

        /** Remote debugging port of WebView2 (only with --dev), used by automated tests. */
        public int? CdpPort { get; private set; }

        /** Print receipts to PDF files in this folder (with the "Microsoft Print to PDF" printer). */
        public string PrintToFileDir { get; private set; }

        public string RenderReceiptJson { get; private set; }
        public string RenderReceiptPng { get; private set; }
        public int? PaperWidthMm { get; private set; }

        public static StartOptions Parse(string[] args)
        {
            string appDir = AppDomain.CurrentDomain.BaseDirectory;
            var options = new StartOptions
            {
                ProfileDir = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.ApplicationData), "LoveTee", "POS"),
                WebRoot = Path.Combine(appDir, "wwwroot"),
            };
            for (int i = 0; i < args.Length; i++)
            {
                string name = args[i];
                switch (name)
                {
                    case "--profile": options.ProfileDir = Path.GetFullPath(Value(args, ref i)); break;
                    case "--web-root": options.WebRoot = Path.GetFullPath(Value(args, ref i)); break;
                    case "--dev": options.Dev = true; break;
                    case "--dev-url": options.DevUrl = Value(args, ref i).TrimEnd('/'); break;
                    case "--cdp-port": options.CdpPort = int.Parse(Value(args, ref i)); break;
                    case "--print-to-file": options.PrintToFileDir = Path.GetFullPath(Value(args, ref i)); break;
                    case "--paper": options.PaperWidthMm = int.Parse(Value(args, ref i)); break;
                    case "--render-receipt":
                        string source = Value(args, ref i);
                        options.RenderReceiptJson = source == "sample" ? source : Path.GetFullPath(source);
                        options.RenderReceiptPng = Path.GetFullPath(Value(args, ref i));
                        break;
                    default: throw new ArgumentException("Tham số không hợp lệ: " + name);
                }
            }
            return options;
        }

        private static string Value(string[] args, ref int i)
        {
            if (i + 1 >= args.Length)
            {
                throw new ArgumentException("Thiếu giá trị cho " + args[i]);
            }
            i++;
            return args[i];
        }
    }
}
