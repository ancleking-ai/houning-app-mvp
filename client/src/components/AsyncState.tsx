interface LoadingStateProps {
  text?: string;
}

export function LoadingState({ text = "加载中..." }: LoadingStateProps) {
  return (
    <div
      className="flex min-h-[200px] flex-col items-center justify-center gap-3 text-gray-500"
      role="status"
      aria-live="polite"
    >
      <span className="inline-block h-8 w-8 animate-spin rounded-full border-4 border-primary-200 border-t-primary-600" />
      <span>{text}</span>
    </div>
  );
}

interface ErrorStateProps {
  message?: string;
  onRetry?: () => void;
}

export function ErrorState({
  message = "加载失败，请重试",
  onRetry,
}: ErrorStateProps) {
  const isBackendIssue =
    message.includes("后端") ||
    message.includes("npm run dev") ||
    message.includes("better-sqlite3");

  return (
    <div className="flex min-h-[200px] flex-col items-center justify-center gap-4 px-4 text-center">
      <p className="break-words text-gray-600">{message}</p>
      {isBackendIssue && (
        <div className="max-w-sm rounded-xl bg-amber-50 px-4 py-3 text-left text-xs text-amber-900">
          <p className="font-medium">开发环境快速修复</p>
          <ol className="mt-2 list-decimal space-y-1 pl-4">
            <li>
              在项目根目录运行 <code className="rounded bg-white px-1">npm run dev</code>
            </li>
            <li>
              若仍失败，运行 <code className="rounded bg-white px-1">npm run rebuild:native</code>
            </li>
            <li>
              首次使用请运行 <code className="rounded bg-white px-1">npm run seed</code>
            </li>
          </ol>
        </div>
      )}
      {onRetry && (
        <button
          type="button"
          onClick={onRetry}
          className="min-h-[48px] rounded-xl bg-primary-600 px-6 font-medium text-white active:bg-primary-700"
        >
          重试
        </button>
      )}
    </div>
  );
}

export function RecipeCardSkeleton() {
  return (
    <div
      className="overflow-hidden rounded-2xl bg-white shadow-sm ring-1 ring-gray-100"
      aria-hidden="true"
    >
      <div className="h-32 animate-pulse bg-primary-100" />
      <div className="space-y-3 p-4">
        <div className="h-5 w-2/3 animate-pulse rounded bg-gray-200" />
        <div className="flex gap-3">
          <div className="h-4 w-20 animate-pulse rounded bg-gray-200" />
          <div className="h-4 w-16 animate-pulse rounded bg-gray-200" />
        </div>
      </div>
    </div>
  );
}

interface RecipeListSkeletonProps {
  count?: number;
}

export function RecipeListSkeleton({ count = 4 }: RecipeListSkeletonProps) {
  return (
    <div className="space-y-4" role="status" aria-label="加载中">
      {Array.from({ length: count }, (_, i) => (
        <RecipeCardSkeleton key={i} />
      ))}
    </div>
  );
}

export function SettingsSkeleton() {
  return (
    <div className="space-y-4" role="status" aria-label="加载中">
      <div className="h-8 w-40 animate-pulse rounded bg-gray-200" />
      <div className="rounded-2xl bg-white p-6 shadow-sm ring-1 ring-gray-100">
        <div className="mx-auto mb-6 h-6 w-32 animate-pulse rounded bg-gray-200" />
        <div className="flex items-center justify-center gap-6">
          <div className="h-12 w-12 animate-pulse rounded-full bg-gray-200" />
          <div className="h-10 w-12 animate-pulse rounded bg-gray-200" />
          <div className="h-12 w-12 animate-pulse rounded-full bg-gray-200" />
        </div>
      </div>
    </div>
  );
}

export function ShoppingListSkeleton() {
  return (
    <div className="space-y-4" role="status" aria-label="加载中">
      <div className="h-14 animate-pulse rounded-xl bg-gray-200" />
      <div className="flex flex-wrap gap-2">
        <div className="h-10 w-28 animate-pulse rounded-full bg-gray-200" />
        <div className="h-10 w-32 animate-pulse rounded-full bg-gray-200" />
      </div>
      {[1, 2, 3].map((i) => (
        <div
          key={i}
          className="overflow-hidden rounded-2xl bg-white ring-1 ring-gray-100"
        >
          <div className="h-12 animate-pulse bg-gray-100" />
          <div className="space-y-3 border-t border-gray-100 p-4">
            <div className="h-5 animate-pulse rounded bg-gray-200" />
            <div className="h-5 w-4/5 animate-pulse rounded bg-gray-200" />
          </div>
        </div>
      ))}
    </div>
  );
}
