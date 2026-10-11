using System;
using System.Collections.Generic;
using System.IO;
using System.Linq;
using System.Net;
using System.Net.Http;
using System.Text;
using System.Threading.Tasks;
using System.Web.Script.Serialization;
using Microsoft.Web.WebView2.Core;

namespace LoveTee.Pos
{
    /**
     * Answers every request of https://pos.lovetee.example inside the WebView: /api and /uploads are forwarded to the
     * server of the settings, everything else is a file of the built frontend (index.html for app routes such as
     * /staff/pos). The page and its API share one origin, so the store network needs no CORS or HTTPS setup.
     */
    internal sealed class WebAppHost
    {
        public const string Host = "pos.lovetee.example";
        public const string Origin = "https://" + Host;

        private static readonly HttpClient Http = new HttpClient(new HttpClientHandler
        {
            AllowAutoRedirect = false,
            UseCookies = false,
            AutomaticDecompression = DecompressionMethods.GZip | DecompressionMethods.Deflate,
        })
        { Timeout = TimeSpan.FromSeconds(30) };

        // headers the browser adds that must not reach the server (Origin would make Spring check CORS)
        private static readonly HashSet<string> SkippedRequestHeaders = new HashSet<string>(StringComparer.OrdinalIgnoreCase)
        {
            "Host", "Origin", "Referer", "Connection", "Content-Length", "Cookie", "Accept-Encoding",
            "Sec-Fetch-Site", "Sec-Fetch-Mode", "Sec-Fetch-Dest", "Sec-Ch-Ua", "Sec-Ch-Ua-Mobile", "Sec-Ch-Ua-Platform",
        };

        private static readonly Dictionary<string, string> MimeTypes = new Dictionary<string, string>(StringComparer.OrdinalIgnoreCase)
        {
            [".html"] = "text/html; charset=utf-8",
            [".js"] = "text/javascript; charset=utf-8",
            [".mjs"] = "text/javascript; charset=utf-8",
            [".css"] = "text/css; charset=utf-8",
            [".json"] = "application/json",
            [".svg"] = "image/svg+xml",
            [".png"] = "image/png",
            [".jpg"] = "image/jpeg",
            [".jpeg"] = "image/jpeg",
            [".gif"] = "image/gif",
            [".webp"] = "image/webp",
            [".ico"] = "image/x-icon",
            [".woff"] = "font/woff",
            [".woff2"] = "font/woff2",
            [".ttf"] = "font/ttf",
            [".txt"] = "text/plain; charset=utf-8",
            [".map"] = "application/json",
        };

        private readonly CoreWebView2Environment _environment;
        private readonly string _webRoot;
        private readonly Func<string> _serverBase;

        static WebAppHost()
        {
            ServicePointManager.SecurityProtocol |= SecurityProtocolType.Tls12;
        }

        public WebAppHost(CoreWebView2Environment environment, string webRoot, Func<string> serverBase)
        {
            _environment = environment;
            _webRoot = Path.GetFullPath(webRoot).TrimEnd(Path.DirectorySeparatorChar) + Path.DirectorySeparatorChar;
            _serverBase = serverBase;
        }

        public bool HasFrontend => File.Exists(Path.Combine(_webRoot, "index.html"));

        public async void OnWebResourceRequested(object sender, CoreWebView2WebResourceRequestedEventArgs e)
        {
            Uri uri;
            if (!Uri.TryCreate(e.Request.Uri, UriKind.Absolute, out uri) || !uri.Host.Equals(Host, StringComparison.OrdinalIgnoreCase))
            {
                return;
            }
            string path = uri.AbsolutePath;
            if (!path.StartsWith("/api/", StringComparison.OrdinalIgnoreCase) && !path.StartsWith("/uploads/", StringComparison.OrdinalIgnoreCase))
            {
                e.Response = ServeFile(path);
                return;
            }
            CoreWebView2Deferral deferral = e.GetDeferral();
            try
            {
                e.Response = await ForwardAsync(e.Request, uri);
            }
            catch (Exception error)
            {
                Log.Error("forward " + e.Request.Method + " " + path, error);
                e.Response = Unreachable(error);
            }
            finally
            {
                deferral.Complete();
            }
        }

        private async Task<CoreWebView2WebResourceResponse> ForwardAsync(CoreWebView2WebResourceRequest request, Uri uri)
        {
            // the body is read here, on the UI thread, before the first await
            byte[] body = null;
            if (request.Content != null)
            {
                using (var buffer = new MemoryStream())
                {
                    request.Content.CopyTo(buffer);
                    body = buffer.ToArray();
                }
            }
            var message = new HttpRequestMessage(new HttpMethod(request.Method), _serverBase() + uri.PathAndQuery);
            if (body != null && body.Length > 0)
            {
                message.Content = new ByteArrayContent(body);
            }
            foreach (KeyValuePair<string, string> header in request.Headers)
            {
                if (SkippedRequestHeaders.Contains(header.Key))
                {
                    continue;
                }
                if (header.Key.StartsWith("Content-", StringComparison.OrdinalIgnoreCase))
                {
                    message.Content?.Headers.TryAddWithoutValidation(header.Key, header.Value);
                }
                else
                {
                    message.Headers.TryAddWithoutValidation(header.Key, header.Value);
                }
            }

            using (HttpResponseMessage response = await Http.SendAsync(message, HttpCompletionOption.ResponseContentRead))
            {
                byte[] content = await response.Content.ReadAsByteArrayAsync();
                var headers = new StringBuilder("Cache-Control: no-store\r\n");
                foreach (var header in response.Content.Headers.Where(h => h.Key == "Content-Type" || h.Key == "Content-Disposition"))
                {
                    headers.Append(header.Key).Append(": ").Append(string.Join(", ", header.Value)).Append("\r\n");
                }
                if (response.Headers.Location != null)
                {
                    headers.Append("Location: ").Append(response.Headers.Location.OriginalString).Append("\r\n");
                }
                if (uri.AbsolutePath.StartsWith("/uploads/", StringComparison.OrdinalIgnoreCase))
                {
                    headers.Replace("Cache-Control: no-store", "Cache-Control: max-age=3600");
                }
                return _environment.CreateWebResourceResponse(new MemoryStream(content), (int)response.StatusCode,
                    string.IsNullOrEmpty(response.ReasonPhrase) ? response.StatusCode.ToString() : response.ReasonPhrase, headers.ToString());
            }
        }

        /** 502 readable by both API versions: message (v1) and detail (v2). */
        private CoreWebView2WebResourceResponse Unreachable(Exception error)
        {
            string text = "Không kết nối được máy chủ " + _serverBase() + ". Kiểm tra mạng hoặc địa chỉ máy chủ trong Cài đặt (Ctrl+Shift+S).";
            if (error is TaskCanceledException)
            {
                text = "Máy chủ " + _serverBase() + " không trả lời. Vui lòng thử lại.";
            }
            string json = new JavaScriptSerializer().Serialize(new Dictionary<string, object>
            {
                ["success"] = false,
                ["message"] = text,
                ["errors"] = new[] { text },
                ["type"] = "urn:lovetee:problem:server-unreachable",
                ["title"] = "Không kết nối được máy chủ",
                ["status"] = 502,
                ["detail"] = text,
                ["code"] = "SERVER_UNREACHABLE",
            });
            return _environment.CreateWebResourceResponse(new MemoryStream(Encoding.UTF8.GetBytes(json)), 502, "Bad Gateway",
                "Content-Type: application/json; charset=utf-8\r\nCache-Control: no-store\r\n");
        }

        private CoreWebView2WebResourceResponse ServeFile(string urlPath)
        {
            string relative = Uri.UnescapeDataString(urlPath).TrimStart('/').Replace('/', Path.DirectorySeparatorChar);
            string file = Path.GetFullPath(Path.Combine(_webRoot, relative));
            if (!file.StartsWith(_webRoot, StringComparison.OrdinalIgnoreCase))
            {
                return Text(404, "Not Found", "Không tìm thấy");
            }
            if (!File.Exists(file))
            {
                if (Path.HasExtension(relative))
                {
                    return Text(404, "Not Found", "Không tìm thấy " + urlPath);
                }
                file = Path.Combine(_webRoot, "index.html"); // route of the single page app (/staff/pos, /login...)
            }
            if (!File.Exists(file))
            {
                return Text(500, "Missing frontend", "Không tìm thấy giao diện POS trong " + _webRoot + ". Hãy cài lại LoveTee POS.");
            }
            string extension = Path.GetExtension(file);
            string type = MimeTypes.TryGetValue(extension, out string known) ? known : "application/octet-stream";
            // file names of the build carry a hash: cache them; index.html always fresh
            string cache = extension.Equals(".html", StringComparison.OrdinalIgnoreCase) ? "no-cache" : "max-age=31536000, immutable";
            return _environment.CreateWebResourceResponse(new MemoryStream(File.ReadAllBytes(file)), 200, "OK",
                "Content-Type: " + type + "\r\nCache-Control: " + cache + "\r\n");
        }

        private CoreWebView2WebResourceResponse Text(int status, string reason, string text) =>
            _environment.CreateWebResourceResponse(new MemoryStream(Encoding.UTF8.GetBytes(text)), status, reason,
                "Content-Type: text/plain; charset=utf-8\r\n");
    }
}
