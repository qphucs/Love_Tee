import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useLocation, useParams } from 'react-router-dom';
import {
  CheckCircle2, ClipboardList, ImagePlus, Lock, MessageCircle, Phone, Send, Sparkles, X,
} from 'lucide-react';
import useAuth from '../../hooks/useAuth';
import useUnsavedChanges from '../../hooks/useUnsavedChanges';
import { Button, Input, Textarea } from '../../components/ui';
import Loading from '../../components/shared/Loading';
import toast from '../../components/feedback/toastStore';
import { assetUrl, CHECK_FIELDS_MESSAGE } from '../../services/apiClient';
import { customInquiryApi, buildInquiryForm } from '../../services/customInquiryApi';
import { getProductById } from '../../services/productApi';
import { loginPathFor } from '../../routes/routePaths';
import PageContainer from '../../components/layout/PageContainer';
import {
  COLOR_OPTIONS, DEFAULT_HOTLINE, PRICE_GUIDE, QUANTITY_OPTIONS, SIZE_OPTIONS, STEPS, STYLE_OPTIONS,
  formatFileSize, formatPhone, isValidPhone, normalizePhone, sizesText, telLink, zaloLink,
} from '../../utils/customInquiry';

const ACCEPT = 'image/jpeg,image/png,image/webp,image/heic,image/heif,.heic,.heif';
const DRAWABLE = ['image/jpeg', 'image/png', 'image/webp'];
const newToken = () => (crypto.randomUUID ? crypto.randomUUID() : `${Date.now()}-${Math.random().toString(16).slice(2)}`);
const today = () => new Date(Date.now() - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 10);

const emptyForm = (user) => ({
  quantityType: 'couple',
  groupSize: '',
  sizes: ['', ''],
  groupSizes: '',
  shirtColor: '',
  otherColor: '',
  customStyle: '',
  neededBy: '',
  description: '',
  note: '',
  contactName: user?.fullName || '',
  contactPhone: user?.phone || '',
  zaloSame: true,
  zaloPhone: '',
});

/** Pill used by every quick choice. */
const Chip = ({ active, onClick, children, ...props }) => (
  <button type="button" onClick={onClick} aria-pressed={active}
    className={`min-h-10 px-4 rounded-full text-sm font-semibold transition-all duration-200 ease-pop ${active
      ? 'bg-ink text-white' : 'bg-warm-100 text-warm-700 hover:bg-warm-200'}`} {...props}>
    {children}
  </button>
);

const Section = ({ number, title, hint, children }) => (
  <section className="bg-white rounded-[22px] shadow-soft p-5 sm:p-6">
    <div className="flex items-start gap-3 mb-4">
      <span className="w-8 h-8 rounded-full bg-primary-600 text-white text-sm font-extrabold flex items-center justify-center shrink-0">{number}</span>
      <div>
        <h2 className="text-lg font-extrabold text-ink">{title}</h2>
        {hint && <p className="text-xs text-warm-500 mt-0.5">{hint}</p>}
      </div>
    </div>
    {children}
  </section>
);

const Label = ({ children }) => <p className="text-xs font-semibold text-warm-700 mb-2">{children}</p>;

/**
 * /custom (and /custom/:productId from "Custom mẫu này"): the customer sends an idea; the shop calls back within 24h.
 * Guests see the steps, prices and samples, and sign in to send.
 */
const CustomInquiryPage = () => {
  const { productId } = useParams();
  const location = useLocation();
  const { user, isAuthenticated, canShop, initializing } = useAuth();
  const [options, setOptions] = useState(null);
  const [form, setForm] = useState(() => emptyForm(user));
  const [images, setImages] = useState([]); // { file, url, drawable, id }
  const [sample, setSample] = useState(null);
  const [errors, setErrors] = useState({});
  const [submitError, setSubmitError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [result, setResult] = useState(null);
  const [clientToken, setClientToken] = useState(newToken);
  const fileInput = useRef(null);
  const formRef = useRef(null);

  const maxImages = options?.maxImages ?? 10;
  const maxImageMb = options?.maxImageMb ?? 20;
  const hotline = options?.hotline || DEFAULT_HOTLINE;
  const dirty = images.length > 0 || Boolean(form.description.trim() || form.note.trim() || sample);
  const { release } = useUnsavedChanges(dirty && !result);

  useEffect(() => {
    customInquiryApi.getOptions().then(setOptions).catch(() => setOptions({ samples: [] }));
  }, []);

  // the signed-in account fills the contact once it is known
  useEffect(() => {
    if (!user) return;
    setForm((current) => ({
      ...current,
      contactName: current.contactName || user.fullName || '',
      contactPhone: current.contactPhone || user.phone || '',
    }));
  }, [user]);

  // "Custom mẫu này" on a product: the model starts the description
  useEffect(() => {
    if (!productId) return;
    getProductById(productId)
      .then((product) => product?.productName && setForm((current) => (current.description ? current
        : { ...current, description: `Mẫu áo: ${product.productName}\n` })))
      .catch(() => {});
  }, [productId]);

  // object URLs of the previews are released when the page closes
  const imagesRef = useRef(images);
  useEffect(() => { imagesRef.current = images; }, [images]);
  useEffect(() => () => imagesRef.current.forEach((image) => image.url && URL.revokeObjectURL(image.url)), []);

  const set = (field, value) => {
    setForm((current) => ({ ...current, [field]: value }));
    setErrors((current) => (current[field] ? { ...current, [field]: undefined } : current));
  };

  const addFiles = (fileList) => {
    const files = Array.from(fileList || []);
    const room = maxImages - images.length;
    const tooBig = files.filter((file) => file.size > maxImageMb * 1024 * 1024);
    const accepted = files.filter((file) => file.size <= maxImageMb * 1024 * 1024).slice(0, Math.max(room, 0));
    if (tooBig.length) toast.warning(`${tooBig.length} ảnh lớn hơn ${maxImageMb}MB chưa được thêm`);
    if (files.length - tooBig.length > room) toast.warning(`Tối đa ${maxImages} ảnh cho mỗi yêu cầu`);
    setImages((current) => [...current, ...accepted.map((file) => {
      const drawable = DRAWABLE.includes(file.type);
      return { file, drawable, url: drawable ? URL.createObjectURL(file) : null, id: newToken() };
    })]);
    setErrors((current) => ({ ...current, images: undefined }));
  };

  const removeImage = (id) => setImages((current) => {
    const image = current.find((item) => item.id === id);
    if (image?.url) URL.revokeObjectURL(image.url);
    return current.filter((item) => item.id !== id);
  });

  const chooseSample = (item) => {
    setSample((current) => (current?.sampleId === item.sampleId ? null : item));
    if (sample?.sampleId !== item.sampleId) {
      toast.success(`Đã gắn mẫu "${item.title}" vào yêu cầu`);
      formRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  };

  const shirtColor = form.shirtColor === 'other' ? form.otherColor.trim() : form.shirtColor;
  const shirtCount = form.quantityType === 'couple' ? 2 : 1;

  const validate = () => {
    const next = {};
    if (form.quantityType === 'group') {
      const size = Number(form.groupSize);
      if (!Number.isInteger(size) || size < 3 || size > 500) next.groupSize = 'Áo nhóm từ 3 đến 500 áo';
    }
    if (form.neededBy && form.neededBy < today()) next.neededBy = 'Ngày cần nhận không được ở quá khứ';
    if (!form.description.trim()) next.description = 'Vui lòng mô tả yêu cầu thiết kế';
    if (!form.contactName.trim()) next.contactName = 'Vui lòng nhập họ tên';
    if (!isValidPhone(form.contactPhone)) next.contactPhone = 'Số điện thoại gồm 10 số, bắt đầu bằng 0';
    if (!form.zaloSame && form.zaloPhone.trim() && !isValidPhone(form.zaloPhone)) next.zaloPhone = 'Số Zalo gồm 10 số, bắt đầu bằng 0';
    return next;
  };

  const submit = async (event) => {
    event.preventDefault();
    if (submitting) return;
    const found = validate();
    setErrors(found);
    setSubmitError('');
    if (Object.keys(found).length) {
      toast.error(CHECK_FIELDS_MESSAGE);
      document.getElementById(`ci-${Object.keys(found)[0]}`)?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      return;
    }
    const payload = {
      quantityType: form.quantityType,
      groupSize: form.quantityType === 'group' ? Number(form.groupSize) : null,
      sizes: sizesText(form.quantityType, form.sizes, form.groupSizes) || null,
      shirtColor: shirtColor || null,
      customStyle: form.customStyle || null,
      neededBy: form.neededBy || null,
      description: form.description.trim(),
      note: form.note.trim() || null,
      contactName: form.contactName.trim(),
      contactPhone: normalizePhone(form.contactPhone),
      zaloPhone: form.zaloSame || !form.zaloPhone.trim() ? null : normalizePhone(form.zaloPhone),
      sampleId: sample?.sampleId ?? null,
      clientToken,
    };
    setSubmitting(true);
    try {
      const created = await customInquiryApi.create(buildInquiryForm(payload, images.map((image) => image.file)));
      release();
      setResult(created);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } catch (err) {
      const fieldErrors = Object.fromEntries((err.fieldErrors || []).map(({ field, message }) => [field, message]));
      setErrors(fieldErrors);
      setSubmitError(err.message);
      toast.error(err.message);
    } finally {
      setSubmitting(false);
    }
  };

  const startOver = () => {
    images.forEach((image) => image.url && URL.revokeObjectURL(image.url));
    setImages([]);
    setSample(null);
    setForm(emptyForm(user));
    setClientToken(newToken());
    setResult(null);
  };

  const samples = useMemo(() => options?.samples || [], [options]);

  // ---------------------------------------------------------------- sent
  if (result) {
    return (
      <div className="max-w-xl mx-auto px-4 py-16 text-center">
        <div className="w-20 h-20 bg-success-50 text-success-600 rounded-[22px] flex items-center justify-center mx-auto mb-6">
          <CheckCircle2 className="w-11 h-11" />
        </div>
        <h1 className="text-2xl font-extrabold text-ink mb-2">Đã gửi yêu cầu custom</h1>
        <p className="text-warm-600 mb-1">Mã yêu cầu: <span className="font-mono font-bold text-primary-600">{result.inquiryCode}</span></p>
        <p className="text-warm-500 mb-8">
          LoveTee sẽ xem yêu cầu và liên hệ bạn trong vòng 24 giờ. Bạn sẽ nhận được thông báo khi shop tiếp nhận.
        </p>
        <div className="flex flex-col sm:flex-row gap-3 justify-center">
          <Link to={`/me/custom/${result.inquiryId}`}><Button icon={ClipboardList} className="w-full">Xem yêu cầu của tôi</Button></Link>
          <Button variant="secondary" onClick={startOver}>Gửi ý tưởng khác</Button>
        </div>
      </div>
    );
  }

  return (
    <PageContainer className="py-8 sm:py-10">
      {/* ------------------------------------------------------------ intro */}
      <header className="mb-8">
        <p className="text-xs font-bold uppercase tracking-widest text-primary-600 mb-2">Áo custom LoveTee</p>
        <h1 className="text-3xl sm:text-4xl font-extrabold text-ink">Thiết kế áo đôi theo ý bạn</h1>
        <p className="text-warm-600 mt-2 max-w-2xl">Gửi ý tưởng và ảnh tham khảo, LoveTee sẽ gọi tư vấn và báo giá cho bạn. Không cần biết thiết kế.</p>
      </header>

      <div className="grid grid-cols-1 lg:grid-cols-5 gap-4 mb-8">
        <ol className="lg:col-span-3 grid grid-cols-1 sm:grid-cols-3 gap-3">
          {STEPS.map((step, index) => (
            <li key={step.title} className="bg-white rounded-[18px] shadow-soft p-4">
              <span className="text-xs font-extrabold text-primary-600">Bước {index + 1}</span>
              <p className="font-bold text-ink mt-1">{step.title}</p>
              <p className="text-xs text-warm-500 mt-1">{step.text}</p>
            </li>
          ))}
        </ol>
        <div className="lg:col-span-2 bg-ink text-white rounded-[18px] p-5">
          <p className="text-xs font-bold uppercase tracking-widest text-primary-300 mb-3">Giá tham khảo</p>
          <ul className="space-y-1.5 text-sm">
            {PRICE_GUIDE.map((item) => (
              <li key={item.label} className="flex justify-between gap-3"><span className="text-white/80">{item.label}</span><span className="font-bold">{item.price}</span></li>
            ))}
          </ul>
          <p className="text-xs text-white/60 mt-3">Giá chính xác được báo sau khi tư vấn, tùy số lượng, chất liệu và độ khó của mẫu.</p>
        </div>
      </div>

      {/* ------------------------------------------------------------ samples */}
      {samples.length > 0 && (
        <section className="mb-8" aria-label="Mẫu khách đã làm">
          <div className="flex items-end justify-between mb-3">
            <h2 className="text-xl font-extrabold text-ink">Mẫu khách đã làm</h2>
            <p className="text-xs text-warm-500 hidden sm:block">Chưa có ý tưởng? Chọn một mẫu để shop làm tương tự.</p>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6 2xl:grid-cols-8 gap-3">
            {samples.map((item) => {
              const chosen = sample?.sampleId === item.sampleId;
              return (
                <div key={item.sampleId} className={`min-w-0 bg-white rounded-[18px] shadow-soft overflow-hidden ${chosen ? 'ring-2 ring-primary-600' : ''}`}>
                  <img src={assetUrl(item.imageUrl)} alt={item.title} loading="lazy" className="w-full aspect-square object-cover" />
                  <div className="p-3">
                    <p className="text-sm font-semibold text-ink line-clamp-2 min-h-10">{item.title}</p>
                    <button type="button" onClick={() => chooseSample(item)}
                      className={`mt-2 w-full min-h-10 rounded-[12px] text-xs font-bold ${chosen ? 'bg-primary-600 text-white' : 'bg-warm-100 text-ink hover:bg-warm-200'}`}>
                      {chosen ? 'Đã chọn mẫu này' : 'Tôi muốn giống mẫu này'}
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* ------------------------------------------------------------ form */}
      <div ref={formRef} className="scroll-mt-28">
        {initializing ? <Loading text="Đang kiểm tra đăng nhập..." /> : !isAuthenticated || !canShop ? (
          <div className="bg-white rounded-[22px] shadow-soft p-8 text-center">
            <Lock className="w-8 h-8 text-primary-600 mx-auto mb-3" />
            <h2 className="text-xl font-extrabold text-ink">Đăng nhập để gửi yêu cầu custom</h2>
            <p className="text-sm text-warm-500 mt-1 mb-5">Đăng nhập giúp bạn nhận thông báo khi shop tiếp nhận và xem lại yêu cầu đã gửi.</p>
            <Link to={loginPathFor(location)}><Button>Đăng nhập</Button></Link>
            <p className="text-sm text-warm-500 mt-4">Hoặc gọi ngay <a href={telLink(hotline)} className="font-bold text-primary-600">{formatPhone(hotline)}</a></p>
          </div>
        ) : (
          <form onSubmit={submit} noValidate className="grid grid-cols-1 lg:grid-cols-2 gap-4 items-start pb-24 lg:pb-0">
            {submitError && (
              <div role="alert" className="lg:col-span-2 rounded-[14px] bg-danger-50 text-danger-700 text-sm p-4">{submitError}</div>
            )}

            <Section number={1} title="Ảnh tham khảo" hint={`Tối đa ${maxImages} ảnh · JPG, PNG, WEBP, HEIC · mỗi ảnh đến ${maxImageMb}MB · không bắt buộc`}>
              <div className="grid grid-cols-3 sm:grid-cols-5 gap-2">
                {images.map((image, index) => (
                  <div key={image.id} className="relative aspect-square rounded-[12px] overflow-hidden bg-warm-100">
                    {image.drawable ? <img src={image.url} alt={`Ảnh ${index + 1}`} className="w-full h-full object-cover" /> : (
                      <div className="w-full h-full flex flex-col items-center justify-center text-xs text-warm-600 p-2 text-center">
                        <ImagePlus className="w-5 h-5 mb-1" /><span className="truncate w-full">{image.file.name}</span>
                      </div>
                    )}
                    <span className="absolute bottom-1 left-1 text-[10px] bg-black/60 text-white px-1.5 rounded">{formatFileSize(image.file.size)}</span>
                    <button type="button" onClick={() => removeImage(image.id)} aria-label={`Bỏ ảnh ${index + 1}`}
                      className="absolute top-1 right-1 w-7 h-7 rounded-full bg-black/60 text-white flex items-center justify-center hover:bg-black/80">
                      <X className="w-4 h-4" />
                    </button>
                  </div>
                ))}
                {images.length < maxImages && (
                  <button type="button" onClick={() => fileInput.current?.click()}
                    className="aspect-square rounded-[12px] border-2 border-dashed border-warm-300 text-warm-600 flex flex-col items-center justify-center gap-1 text-xs font-semibold hover:bg-warm-50">
                    <ImagePlus className="w-6 h-6" /> Thêm ảnh
                    <span className="text-warm-400 font-normal">{images.length}/{maxImages}</span>
                  </button>
                )}
              </div>
              <input ref={fileInput} type="file" accept={ACCEPT} multiple className="hidden"
                onChange={(event) => { addFiles(event.target.files); event.target.value = ''; }} />
              <p className="flex items-center gap-1.5 text-xs text-warm-500 mt-3">
                <Lock className="w-3.5 h-3.5" /> Ảnh chỉ dùng để thiết kế, không công khai. Chỉ bạn và LoveTee xem được.
              </p>
            </Section>

            <Section number={2} title="Yêu cầu thiết kế" hint="Chọn nhanh những gì bạn đã biết, phần còn lại shop sẽ tư vấn">
              <div className="space-y-5">
                <div>
                  <Label>Số lượng</Label>
                  <div className="flex flex-wrap gap-2">
                    {QUANTITY_OPTIONS.map((option) => (
                      <Chip key={option.value} active={form.quantityType === option.value} onClick={() => set('quantityType', option.value)}>{option.label}</Chip>
                    ))}
                  </div>
                  {form.quantityType === 'group' && (
                    <Input id="ci-groupSize" className="mt-3 max-w-[200px]" type="number" min={3} max={500} label="Số áo của nhóm" required
                      value={form.groupSize} onChange={(event) => set('groupSize', event.target.value)} error={errors.groupSize} />
                  )}
                </div>

                <div>
                  <Label>Size</Label>
                  {form.quantityType === 'group' ? (
                    <Input value={form.groupSizes} onChange={(event) => set('groupSizes', event.target.value)} maxLength={200}
                      placeholder="5 áo M, 4 áo L, 3 áo XL" />
                  ) : Array.from({ length: shirtCount }).map((_, index) => (
                    <div key={index} className="flex flex-wrap items-center gap-2 mb-2">
                      {shirtCount > 1 && <span className="text-sm text-warm-600 w-12">Áo {index + 1}</span>}
                      {SIZE_OPTIONS.map((size) => (
                        <Chip key={size} active={form.sizes[index] === size}
                          onClick={() => setForm((current) => ({
                            ...current,
                            sizes: current.sizes.map((value, position) => (position === index ? (value === size ? '' : size) : value)),
                          }))}>
                          {size}
                        </Chip>
                      ))}
                    </div>
                  ))}
                </div>

                <div>
                  <Label>Màu áo</Label>
                  <div className="flex flex-wrap gap-2">
                    {COLOR_OPTIONS.map((color) => (
                      <Chip key={color.value} active={form.shirtColor === color.value} onClick={() => set('shirtColor', form.shirtColor === color.value ? '' : color.value)}>
                        <span className="inline-flex items-center gap-2">
                          <span className="w-4 h-4 rounded-full ring-1 ring-black/15" style={{ backgroundColor: color.swatch }} />{color.value}
                        </span>
                      </Chip>
                    ))}
                    <Chip active={form.shirtColor === 'other'} onClick={() => set('shirtColor', form.shirtColor === 'other' ? '' : 'other')}>Màu khác</Chip>
                  </div>
                  {form.shirtColor === 'other' && (
                    <Input className="mt-3 max-w-xs" maxLength={50} placeholder="Xanh mint" value={form.otherColor}
                      onChange={(event) => set('otherColor', event.target.value)} />
                  )}
                </div>

                <div>
                  <Label>Kiểu in</Label>
                  <div className="flex flex-wrap gap-2">
                    {STYLE_OPTIONS.map((option) => (
                      <Chip key={option.value} active={form.customStyle === option.value}
                        onClick={() => set('customStyle', form.customStyle === option.value ? '' : option.value)}>{option.label}</Chip>
                    ))}
                  </div>
                </div>

                <Input id="ci-neededBy" type="date" className="max-w-[220px]" label="Ngày cần nhận" min={today()}
                  value={form.neededBy} onChange={(event) => set('neededBy', event.target.value)} error={errors.neededBy}
                  helperText="Để shop báo bạn có kịp không" />

                {sample && (
                  <div className="flex items-center gap-3 rounded-[14px] bg-primary-50 p-2.5">
                    <img src={assetUrl(sample.imageUrl)} alt="" className="w-12 h-12 rounded-[10px] object-cover" />
                    <p className="text-sm flex-1 min-w-0"><span className="text-warm-600">Muốn giống mẫu: </span><span className="font-semibold text-ink">{sample.title}</span></p>
                    <button type="button" onClick={() => setSample(null)} aria-label="Bỏ mẫu đã chọn" className="w-9 h-9 rounded-full hover:bg-white flex items-center justify-center">
                      <X className="w-4 h-4" />
                    </button>
                  </div>
                )}

                <Textarea id="ci-description" label="Mô tả ý tưởng" required rows={4} maxLength={2000} showCount
                  value={form.description} onChange={(event) => set('description', event.target.value)} error={errors.description}
                  placeholder="In chữ 'Mãi bên nhau' ở ngực trái, mặt sau in ảnh 2 đứa theo phong cách hoạt hình…" />
              </div>
            </Section>

            <Section number={3} title="Ghi chú" hint="Không bắt buộc">
              <Textarea rows={2} maxLength={1000} value={form.note} onChange={(event) => set('note', event.target.value)}
                placeholder="Làm quà kỷ niệm, gọi cho mình sau 18h…" error={errors.note} />
            </Section>

            <Section number={4} title="Thông tin liên hệ" hint="Shop sẽ gọi điện hoặc nhắn Zalo cho bạn qua số này">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <Input id="ci-contactName" label="Họ tên" required maxLength={100} value={form.contactName}
                  onChange={(event) => set('contactName', event.target.value)} error={errors.contactName} />
                <Input id="ci-contactPhone" label="Số điện thoại" required type="tel" inputMode="tel" placeholder="0912 345 678"
                  value={form.contactPhone} onChange={(event) => set('contactPhone', event.target.value)} error={errors.contactPhone} />
              </div>
              <label className="flex items-center gap-2 text-sm text-warm-700 mt-4 min-h-10 cursor-pointer">
                <input type="checkbox" checked={form.zaloSame} onChange={(event) => set('zaloSame', event.target.checked)}
                  className="w-4 h-4 accent-primary-600" />
                Zalo trùng số điện thoại
              </label>
              {!form.zaloSame && (
                <Input id="ci-zaloPhone" className="mt-2 sm:max-w-[50%]" label="Số Zalo" type="tel" inputMode="tel"
                  value={form.zaloPhone} onChange={(event) => set('zaloPhone', event.target.value)} error={errors.zaloPhone}
                  helperText="Để trống nếu bạn không dùng Zalo" />
              )}
            </Section>

            {/* always visible at the bottom of the phone screen; in place on a large screen */}
            <div className="lg:col-span-2 fixed lg:static inset-x-0 bottom-0 z-40 bg-white/95 lg:bg-transparent backdrop-blur lg:backdrop-blur-none border-t border-warm-200 lg:border-0 p-3 lg:p-0">
              <div className="flex items-center gap-3">
                <a href={zaloLink(hotline)} target="_blank" rel="noreferrer" aria-label="Nhắn Zalo cho shop"
                  className="lg:hidden w-12 h-12 shrink-0 rounded-[14px] bg-warm-100 flex items-center justify-center text-ink">
                  <MessageCircle className="w-5 h-5" />
                </a>
                <Button type="submit" size="lg" loading={submitting} icon={Send} className="flex-1 lg:flex-none lg:min-w-[260px]">
                  Gửi yêu cầu custom
                </Button>
              </div>
            </div>
          </form>
        )}
      </div>

      {/* ------------------------------------------------------------ help */}
      <div className="mt-8 rounded-[18px] bg-warm-100 p-5 flex flex-col sm:flex-row sm:items-center gap-3">
        <Sparkles className="w-6 h-6 text-primary-600 shrink-0" />
        <p className="text-sm text-warm-700 flex-1">Cần tư vấn nhanh? Gọi hoặc nhắn Zalo cho LoveTee.</p>
        <div className="flex gap-2">
          <a href={telLink(hotline)} className="inline-flex items-center gap-2 h-10 px-4 rounded-[14px] bg-white text-sm font-bold text-ink">
            <Phone className="w-4 h-4" /> {formatPhone(hotline)}
          </a>
          <a href={zaloLink(hotline)} target="_blank" rel="noreferrer" className="inline-flex items-center gap-2 h-10 px-4 rounded-[14px] bg-white text-sm font-bold text-ink">
            <MessageCircle className="w-4 h-4" /> Zalo
          </a>
        </div>
      </div>
    </PageContainer>
  );
};

export default CustomInquiryPage;
