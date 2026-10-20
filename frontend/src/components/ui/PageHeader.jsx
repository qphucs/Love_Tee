import { ArrowLeft } from 'lucide-react';
import { useNavigate } from 'react-router-dom';

export const PageHeader = ({
  title,
  description,
  breadcrumbs,
  actions,
  back = false,
  onBack,
  className = '',
}) => {
  const navigate = useNavigate();

  const handleBack = () => {
    if (onBack) onBack();
    else navigate(-1);
  };

  return (
    <div className={`flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 mb-6 sm:mb-8 ${className}`}>
      <div className="min-w-0 flex-1">
        {breadcrumbs && (
          <nav className="flex items-center gap-1.5 text-xs text-warm-500 mb-2 font-medium" aria-label="Breadcrumb">
            {breadcrumbs}
          </nav>
        )}

        <div className="flex items-center gap-3">
          {back && (
            <button
              type="button"
              onClick={handleBack}
              className="p-1.5 -ml-1 text-warm-500 hover:text-warm-900 hover:bg-warm-100 rounded-lg transition-colors"
              aria-label="Quay lại"
            >
              <ArrowLeft className="w-5 h-5" />
            </button>
          )}

          <div>
            <h1 className="text-xl sm:text-2xl font-bold text-warm-900 tracking-tight leading-tight">
              {title}
            </h1>
            {description && (
              <p className="mt-1 text-xs sm:text-sm text-warm-500 max-w-2xl">
                {description}
              </p>
            )}
          </div>
        </div>
      </div>

      {actions && (
        <div className="flex items-center flex-wrap gap-2.5 sm:self-center shrink-0">
          {actions}
        </div>
      )}
    </div>
  );
};

export default PageHeader;
