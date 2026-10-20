using System;
using System.Collections;
using System.Collections.Generic;
using System.Globalization;
using System.Linq;
using System.Web.Script.Serialization;

namespace LoveTee.Pos
{
    public sealed class ReceiptLine
    {
        public string Name { get; set; }
        public string Option { get; set; }
        public int Quantity { get; set; }
        public decimal UnitPrice { get; set; }
        public decimal LineTotal { get; set; }
    }

    public sealed class ReceiptPayment
    {
        public string Label { get; set; }
        public decimal Amount { get; set; }
        public decimal? CashGiven { get; set; }
        public decimal? Change { get; set; }
    }

    /** What a counter receipt shows, read from the invoice detail of the API (POST /pos/invoices, GET /staff/invoices/{id}). */
    public sealed class ReceiptData
    {
        private static readonly Dictionary<string, string> PaymentLabels = new Dictionary<string, string>
        {
            ["cash"] = "Tiền mặt",
            ["bank_transfer"] = "Chuyển khoản",
            ["card_pos"] = "Thẻ (máy POS)",
            ["cod"] = "Thanh toán khi nhận hàng",
            ["vnpay"] = "VNPay",
            ["momo"] = "MoMo",
        };

        public string StoreName { get; set; }
        public string StoreAddress { get; set; }
        public string StorePhone { get; set; }
        public string InvoiceCode { get; set; }
        public DateTime? CreatedAt { get; set; }
        public string Cashier { get; set; }
        public string CustomerName { get; set; }
        public string CustomerPhone { get; set; }
        public List<ReceiptLine> Lines { get; } = new List<ReceiptLine>();
        public decimal Subtotal { get; set; }
        public decimal Discount { get; set; }
        public string DiscountCodes { get; set; }
        public decimal Total { get; set; }
        public List<ReceiptPayment> Payments { get; } = new List<ReceiptPayment>();
        public string Footer { get; set; }

        public static ReceiptData FromInvoiceJson(string json, string footer)
        {
            var detail = new JavaScriptSerializer { MaxJsonLength = int.MaxValue }.DeserializeObject(json) as IDictionary<string, object>;
            return FromInvoiceDetail(detail, footer);
        }

        /**
         * The header and the thank-you line are the shop information: the "store" of the invoice detail (the server's
         * shop settings), else the last /store-info read; fallbackFooter (settings of this machine) only when the shop
         * has none.
         */
        public static ReceiptData FromInvoiceDetail(IDictionary<string, object> detail, string fallbackFooter)
        {
            var invoice = Map(detail, "invoice") ?? throw new ArgumentException("Thiếu dữ liệu hoá đơn");
            var shop = StoreInfo.FromMap(Map(detail, "store")) ?? StoreInfo.Last;
            var seller = Map(detail, "seller");
            var receipt = new ReceiptData
            {
                StoreName = shop?.StoreName,
                StoreAddress = shop?.Address,
                StorePhone = shop?.Phone,
                InvoiceCode = Text(invoice, "invoiceCode"),
                CreatedAt = Date(invoice, "createdAt"),
                Cashier = Text(seller, "fullName"),
                CustomerName = Text(invoice, "buyerName"),
                CustomerPhone = Text(invoice, "buyerPhone"),
                Subtotal = Money(invoice, "subtotalAmount"),
                Discount = Money(invoice, "discountAmount"),
                Total = Money(invoice, "grandTotal"),
                Footer = shop?.ReceiptFooter ?? fallbackFooter,
            };
            foreach (var item in List(invoice, "items"))
            {
                receipt.Lines.Add(new ReceiptLine
                {
                    Name = Text(item, "productName"),
                    // "Size: M | Màu: Hồng" -> "M / Hồng", the SKU when there is no option
                    Option = (Text(item, "option") ?? "").Replace("Size: ", "").Replace(" | Màu: ", " / ").Trim() is string option
                             && option.Length > 0 ? option : Text(item, "sku"),
                    Quantity = (int)Money(item, "quantity"),
                    UnitPrice = Money(item, "unitPrice"),
                    LineTotal = Money(item, "lineTotal"),
                });
            }
            receipt.DiscountCodes = string.Join(", ", List(detail, "vouchers").Select(voucher => Text(voucher, "code")).Where(code => code != null));
            foreach (var payment in List(detail, "payments"))
            {
                string method = Text(payment, "method") ?? "";
                receipt.Payments.Add(new ReceiptPayment
                {
                    Label = PaymentLabels.TryGetValue(method, out string label) ? label : method,
                    Amount = Money(payment, "amount"),
                    CashGiven = method == "cash" ? NullableMoney(payment, "cashGiven") : null,
                    Change = method == "cash" ? NullableMoney(payment, "changeAmount") : null,
                });
            }
            return receipt;
        }

        /** The receipt of "In thử" in the settings: the shop information of the server (shop null = not reachable). */
        public static ReceiptData Sample(StoreInfo shop, string fallbackFooter)
        {
            var receipt = new ReceiptData
            {
                StoreName = shop?.StoreName ?? "LoveTee",
                StoreAddress = shop == null ? "(chưa đọc được thông tin cửa hàng từ máy chủ)" : shop.Address,
                StorePhone = shop?.Phone,
                InvoiceCode = "IN-THU",
                CreatedAt = DateTime.Now,
                Cashier = "Nhân viên bán hàng",
                CustomerName = "Khách lẻ",
                Subtotal = 650000,
                Discount = 65000,
                DiscountCodes = "LOVE10",
                Total = 585000,
                Footer = shop?.ReceiptFooter ?? fallbackFooter,
            };
            receipt.Lines.Add(new ReceiptLine { Name = "Áo thun đôi Tình Yêu", Option = "M / Hồng pastel", Quantity = 2, UnitPrice = 250000, LineTotal = 500000 });
            receipt.Lines.Add(new ReceiptLine { Name = "Móc khoá đôi khắc tên", Option = "Free / Gỗ", Quantity = 1, UnitPrice = 150000, LineTotal = 150000 });
            receipt.Payments.Add(new ReceiptPayment { Label = "Tiền mặt", Amount = 585000, CashGiven = 600000, Change = 15000 });
            return receipt;
        }

        // ------------------------------------------------------------------ JSON helpers

        private static IDictionary<string, object> Map(IDictionary<string, object> parent, string key) =>
            parent != null && parent.TryGetValue(key, out object value) ? value as IDictionary<string, object> : null;

        private static IEnumerable<IDictionary<string, object>> List(IDictionary<string, object> parent, string key) =>
            parent != null && parent.TryGetValue(key, out object value) && value is IEnumerable items && !(value is string)
                ? items.OfType<IDictionary<string, object>>()
                : Enumerable.Empty<IDictionary<string, object>>();

        private static string Text(IDictionary<string, object> parent, string key) =>
            parent != null && parent.TryGetValue(key, out object value) && value != null && value.ToString().Trim().Length > 0
                ? value.ToString().Trim()
                : null;

        private static decimal? NullableMoney(IDictionary<string, object> parent, string key)
        {
            string text = Text(parent, key);
            return text != null && decimal.TryParse(text, NumberStyles.Number, CultureInfo.InvariantCulture, out decimal value) ? value : (decimal?)null;
        }

        private static decimal Money(IDictionary<string, object> parent, string key) => NullableMoney(parent, key) ?? 0m;

        private static DateTime? Date(IDictionary<string, object> parent, string key)
        {
            string text = Text(parent, key);
            return text != null && DateTime.TryParse(text, CultureInfo.InvariantCulture, DateTimeStyles.AllowWhiteSpaces, out DateTime value)
                ? value
                : (DateTime?)null;
        }
    }
}
