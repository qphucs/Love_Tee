using System;
using System.Collections.Generic;
using System.Net.Http;
using System.Text;
using System.Threading.Tasks;
using System.Web.Script.Serialization;

namespace LoveTee.Pos
{
    /**
     * Information of the one shop (GET /api/v2/store-info, public): name, address, phone and the thank-you line printed
     * at the bottom of the receipt. The admin edits it in "Cài đặt" of the web app. The last answer is kept in memory so a
     * receipt still has a header when the server cannot be reached for a moment.
     */
    public sealed class StoreInfo
    {
        private static readonly object Gate = new object();
        private static StoreInfo _last;

        public string StoreName { get; set; }
        public string Address { get; set; }
        public string Phone { get; set; }
        public string ReceiptFooter { get; set; }

        /** The last information read from the server, null before the first answer. */
        public static StoreInfo Last
        {
            get { lock (Gate) { return _last; } }
        }

        /** Reads /api/v2/store-info of the server; null (and the error logged) when it does not answer. */
        public static async Task<StoreInfo> LoadAsync(string serverBase)
        {
            try
            {
                using (var http = new HttpClient { Timeout = TimeSpan.FromSeconds(8) })
                {
                    byte[] body = await http.GetByteArrayAsync(serverBase.TrimEnd('/') + "/api/v2/store-info").ConfigureAwait(false);
                    var map = new JavaScriptSerializer().DeserializeObject(Encoding.UTF8.GetString(body)) as IDictionary<string, object>;
                    var info = FromMap(map);
                    if (info != null)
                    {
                        lock (Gate)
                        {
                            _last = info;
                        }
                    }
                    return info;
                }
            }
            catch (Exception e)
            {
                Log.Error("load store info", e);
                return null;
            }
        }

        /** { storeName, address, phone, receiptFooter } of /store-info or of the "store" of an invoice detail. */
        public static StoreInfo FromMap(IDictionary<string, object> map)
        {
            if (map == null)
            {
                return null;
            }
            string Text(string key) => map.TryGetValue(key, out object value) && value is string text && text.Trim().Length > 0 ? text.Trim() : null;
            return new StoreInfo
            {
                StoreName = Text("storeName"),
                Address = Text("address"),
                Phone = Text("phone"),
                ReceiptFooter = Text("receiptFooter"),
            };
        }
    }
}
