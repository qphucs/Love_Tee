using System;
using System.IO;
using System.Text;

namespace LoveTee.Pos
{
    /** One text file per day in the profile's logs folder (kept 14 days). Never throws. */
    internal static class Log
    {
        private static readonly object Gate = new object();
        private static string _dir;

        public static void Init(string dir)
        {
            _dir = dir;
            try
            {
                Directory.CreateDirectory(dir);
                foreach (string file in Directory.GetFiles(dir, "pos-*.log"))
                {
                    if (File.GetLastWriteTime(file) < DateTime.Now.AddDays(-14))
                    {
                        File.Delete(file);
                    }
                }
            }
            catch (Exception)
            {
                // logging is best effort
            }
        }

        public static void Info(string message) => Write("INFO ", message);

        public static void Error(string context, Exception error) => Write("ERROR", context + ": " + error);

        private static void Write(string level, string message)
        {
            if (_dir == null)
            {
                return;
            }
            try
            {
                lock (Gate)
                {
                    File.AppendAllText(Path.Combine(_dir, "pos-" + DateTime.Now.ToString("yyyyMMdd") + ".log"),
                        DateTime.Now.ToString("HH:mm:ss.fff") + " " + level + " " + message + Environment.NewLine, Encoding.UTF8);
                }
            }
            catch (Exception)
            {
                // logging is best effort
            }
        }
    }
}
