using System;
using System.Drawing;
using System.Globalization;

namespace LoveTee.Pos
{
    /**
     * Draws a receipt in millimetres (Graphics.PageUnit = Millimeter) inside a column of the printable width, so the same
     * layout goes to a thermal printer, a PDF or a picture. Vietnamese text is drawn with a Windows font (no printer
     * code page needed).
     */
    public static class ReceiptRenderer
    {
        private static readonly CultureInfo Vietnamese = CultureInfo.GetCultureInfo("vi-VN");

        /** Printable width of a roll: 72 mm on 80 mm paper, 48 mm on 58 mm paper. */
        public static float ContentWidthMm(int paperWidthMm) => paperWidthMm == 58 ? 48f : 72f;

        /** Draws (or only measures when draw is false); returns the height used in millimetres. */
        public static float Draw(Graphics g, ReceiptData r, float width, bool draw)
        {
            bool narrow = width < 60;
            using (var body = new Font("Arial", narrow ? 7.5f : 8.5f, FontStyle.Regular, GraphicsUnit.Point))
            using (var bold = new Font("Arial", narrow ? 7.5f : 8.5f, FontStyle.Bold, GraphicsUnit.Point))
            using (var title = new Font("Arial", narrow ? 12f : 14f, FontStyle.Bold, GraphicsUnit.Point))
            using (var big = new Font("Arial", narrow ? 9.5f : 11f, FontStyle.Bold, GraphicsUnit.Point))
            using (var pen = new Pen(Color.Black, 0.2f) { DashStyle = System.Drawing.Drawing2D.DashStyle.Dash })
            {
                var layout = new Layout(g, width, draw);
                // the shop name of the settings (/store-info) is the title of the receipt
                layout.Center(string.IsNullOrWhiteSpace(r.StoreName) ? "LoveTee" : r.StoreName, title);
                layout.Center(r.StoreAddress, body);
                if (r.StorePhone != null)
                {
                    layout.Center("ĐT: " + r.StorePhone, body);
                }
                layout.Gap(1.5f);
                layout.Center("HOÁ ĐƠN BÁN HÀNG", big);
                layout.Center("Số: " + r.InvoiceCode, body);
                if (r.CreatedAt.HasValue)
                {
                    layout.Center(r.CreatedAt.Value.ToString("dd/MM/yyyy HH:mm"), body);
                }
                layout.Rule(pen);
                if (r.Cashier != null)
                {
                    layout.Row("Thu ngân", r.Cashier, body);
                }
                layout.Row("Khách hàng", r.CustomerName ?? "Khách lẻ", body);
                if (r.CustomerPhone != null)
                {
                    layout.Row("SĐT", r.CustomerPhone, body);
                }
                layout.Rule(pen);
                foreach (var line in r.Lines)
                {
                    layout.Left(line.Name, bold);
                    string quantity = line.Quantity + " x " + Money(line.UnitPrice);
                    if (narrow && line.Option != null)
                    {
                        layout.Left(line.Option, body); // 58 mm: the option on its own line
                    }
                    layout.Row(!narrow && line.Option != null ? line.Option + "   " + quantity : quantity, Money(line.LineTotal), body);
                    layout.Gap(0.8f);
                }
                layout.Rule(pen);
                layout.Row("Tạm tính", Money(r.Subtotal), body);
                if (r.Discount > 0)
                {
                    layout.Row("Giảm giá" + (string.IsNullOrEmpty(r.DiscountCodes) ? "" : " (" + r.DiscountCodes + ")"), "-" + Money(r.Discount), body);
                }
                layout.Row("TỔNG CỘNG", Money(r.Total), big);
                if (r.Payments.Count > 0)
                {
                    layout.Rule(pen);
                    foreach (var payment in r.Payments)
                    {
                        layout.Row(payment.Label, Money(payment.Amount), body);
                        if (payment.CashGiven.HasValue)
                        {
                            layout.Row("   Khách đưa", Money(payment.CashGiven.Value), body);
                            layout.Row("   Tiền thừa", Money(payment.Change ?? 0), body);
                        }
                    }
                }
                layout.Rule(pen);
                if (!string.IsNullOrWhiteSpace(r.Footer))
                {
                    layout.Center(r.Footer, body);
                }
                layout.Gap(2f);
                return layout.Y;
            }
        }

        /** 250.000đ: the ₫ sign of most fonts is too small to read on thermal paper. */
        public static string Money(decimal value) => value.ToString("#,##0", Vietnamese) + "đ";

        /** Lines going down the column; text wraps inside the width. */
        private sealed class Layout
        {
            private readonly Graphics _g;
            private readonly float _width;
            private readonly bool _draw;
            private readonly StringFormat _center = new StringFormat { Alignment = StringAlignment.Center };
            private readonly StringFormat _right = new StringFormat { Alignment = StringAlignment.Far };
            private readonly StringFormat _left = new StringFormat();

            public float Y { get; private set; }

            public Layout(Graphics g, float width, bool draw)
            {
                _g = g;
                _width = width;
                _draw = draw;
            }

            public void Center(string text, Font font) => Block(text, font, _center);

            public void Left(string text, Font font) => Block(text, font, _left);

            /** Label on the left (wraps), value on the right of the same line. */
            public void Row(string label, string value, Font font)
            {
                float valueWidth = Math.Min(_g.MeasureString(value, font).Width + 0.5f, _width * 0.55f);
                float labelWidth = _width - valueWidth - 1f;
                SizeF labelSize = _g.MeasureString(label, font, new SizeF(labelWidth, 1000f), _left);
                SizeF valueSize = _g.MeasureString(value, font, new SizeF(valueWidth, 1000f), _right);
                if (_draw)
                {
                    _g.DrawString(label, font, Brushes.Black, new RectangleF(0, Y, labelWidth, labelSize.Height + 1f), _left);
                    _g.DrawString(value, font, Brushes.Black, new RectangleF(_width - valueWidth, Y, valueWidth, valueSize.Height + 1f), _right);
                }
                Y += Math.Max(labelSize.Height, valueSize.Height);
            }

            public void Rule(Pen pen)
            {
                Y += 1f;
                if (_draw)
                {
                    _g.DrawLine(pen, 0, Y, _width, Y);
                }
                Y += 1.2f;
            }

            public void Gap(float mm) => Y += mm;

            private void Block(string text, Font font, StringFormat format)
            {
                if (string.IsNullOrWhiteSpace(text))
                {
                    return;
                }
                SizeF size = _g.MeasureString(text, font, new SizeF(_width, 1000f), format);
                if (_draw)
                {
                    _g.DrawString(text, font, Brushes.Black, new RectangleF(0, Y, _width, size.Height + 1f), format);
                }
                Y += size.Height;
            }
        }
    }
}
