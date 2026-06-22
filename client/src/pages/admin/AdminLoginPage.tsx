import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { AdminApiError, adminApi } from "../../api/admin";
import { setAdminToken } from "../../utils/adminAuth";

export default function AdminLoginPage() {
  const navigate = useNavigate();
  const [token, setToken] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    setLoading(true);
    setError(null);
    try {
      await adminApi.verify(token.trim());
      setAdminToken(token.trim());
      navigate("/admin", { replace: true });
    } catch (err) {
      setError(err instanceof AdminApiError ? err.message : "登录失败");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="flex min-h-screen items-center justify-center bg-gray-100 px-4">
      <form
        onSubmit={(event) => void handleSubmit(event)}
        className="w-full max-w-sm rounded-2xl bg-white p-6 shadow-sm ring-1 ring-gray-200"
      >
        <h1 className="text-xl font-semibold text-gray-900">店长登录</h1>
        <p className="mt-1 text-sm text-gray-500">
          输入服务端配置的 ADMIN_TOKEN（默认开发口令见 .env.example）
        </p>
        <label className="mt-4 block">
          <span className="mb-1 block text-sm text-gray-600">管理口令</span>
          <input
            type="password"
            value={token}
            onChange={(event) => setToken(event.target.value)}
            className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm"
            placeholder="ADMIN_TOKEN"
            autoComplete="current-password"
          />
        </label>
        {error && <p className="mt-3 text-sm text-red-600">{error}</p>}
        <button
          type="submit"
          disabled={loading || !token.trim()}
          className="mt-4 w-full rounded-lg bg-emerald-600 py-2.5 text-sm font-medium text-white disabled:opacity-50"
        >
          {loading ? "验证中..." : "进入店长台"}
        </button>
        <a href="/" className="mt-4 block text-center text-sm text-emerald-600">
          返回会员端
        </a>
      </form>
    </div>
  );
}
