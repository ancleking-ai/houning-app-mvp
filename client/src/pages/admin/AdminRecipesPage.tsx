import { useCallback, useEffect, useState } from "react";
import { AdminApiError, adminApi } from "../../api/admin";
import AdminImageUpload from "../../components/admin/AdminImageUpload";
import type { Product, RecipeDetail, RecipeIngredientInput, RecipeSummary } from "../../types/api";

const EMPTY_RECIPE = {
  recipe_id: "",
  recipe_name: "",
  category_tags: "家常菜",
  cooking_time_minutes: "20",
  difficulty: "简单",
  health_tags: "清淡",
  steps: "1.待补充做法步骤。",
};

function toIngredientRows(detail: RecipeDetail): RecipeIngredientInput[] {
  return detail.ingredients.map((item) => ({
    product_id: item.product_id,
    quantity_per_base_serving: item.quantity_per_base_serving,
    unit: item.unit,
  }));
}

export default function AdminRecipesPage() {
  const [recipes, setRecipes] = useState<RecipeSummary[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [nextRecipeId, setNextRecipeId] = useState("");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [detail, setDetail] = useState<RecipeDetail | null>(null);
  const [ingredientRows, setIngredientRows] = useState<RecipeIngredientInput[]>([]);
  const [showCreate, setShowCreate] = useState(false);
  const [createForm, setCreateForm] = useState(EMPTY_RECIPE);
  const [loading, setLoading] = useState(true);
  const [detailLoading, setDetailLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [savingIngredients, setSavingIngredients] = useState(false);
  const [creating, setCreating] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  const loadList = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [recipeData, productData, meta] = await Promise.all([
        adminApi.getRecipes(),
        adminApi.getProducts(),
        adminApi.getMeta(),
      ]);
      setRecipes(recipeData.recipes);
      setProducts(productData.products);
      setNextRecipeId(meta.next_recipe_id);
      setCreateForm((prev) => ({ ...prev, recipe_id: meta.next_recipe_id }));
    } catch (err) {
      setError(err instanceof AdminApiError ? err.message : "加载失败");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadList();
  }, [loadList]);

  const loadDetail = useCallback(async (recipeId: string) => {
    setSelectedId(recipeId);
    setDetailLoading(true);
    setError(null);
    setMessage(null);
    try {
      const loaded = await adminApi.getRecipe(recipeId);
      setDetail(loaded);
      setIngredientRows(toIngredientRows(loaded));
    } catch (err) {
      setError(err instanceof AdminApiError ? err.message : "加载详情失败");
      setDetail(null);
      setIngredientRows([]);
    } finally {
      setDetailLoading(false);
    }
  }, []);

  const handleSaveRecipe = async () => {
    if (!detail || !selectedId) {
      return;
    }
    setSaving(true);
    setError(null);
    setMessage(null);
    try {
      const updated = await adminApi.patchRecipe(selectedId, {
        recipe_name: detail.recipe_name,
        category_tags: detail.category_tags,
        cooking_time_minutes: detail.cooking_time_minutes,
        difficulty: detail.difficulty,
        health_tags: detail.health_tags ?? "清淡",
        steps: detail.steps,
      });
      setDetail(updated);
      setIngredientRows(toIngredientRows(updated));
      setRecipes((prev) =>
        prev.map((item) =>
          item.recipe_id === selectedId
            ? { ...item, ...updated, health_tags: updated.health_tags }
            : item
        )
      );
      setMessage("菜谱信息已保存");
    } catch (err) {
      setError(err instanceof AdminApiError ? err.message : "保存失败");
    } finally {
      setSaving(false);
    }
  };

  const handleSaveIngredients = async () => {
    if (!selectedId) {
      return;
    }
    setSavingIngredients(true);
    setError(null);
    setMessage(null);
    try {
      const updated = await adminApi.saveRecipeIngredients(selectedId, ingredientRows);
      setDetail(updated);
      setIngredientRows(toIngredientRows(updated));
      setMessage("食材关联已保存");
    } catch (err) {
      setError(err instanceof AdminApiError ? err.message : "保存食材失败");
    } finally {
      setSavingIngredients(false);
    }
  };

  const handleCreateRecipe = async () => {
    setCreating(true);
    setError(null);
    setMessage(null);
    try {
      const created = await adminApi.createRecipe({
        recipe_id: createForm.recipe_id.trim() || undefined,
        recipe_name: createForm.recipe_name.trim(),
        category_tags: createForm.category_tags.trim(),
        cooking_time_minutes: createForm.cooking_time_minutes
          ? Number(createForm.cooking_time_minutes)
          : null,
        difficulty: createForm.difficulty.trim() || null,
        health_tags: createForm.health_tags.trim(),
        steps: createForm.steps.trim(),
        ingredients: [],
      });
      setRecipes((prev) => [...prev, created].sort((a, b) => a.recipe_id.localeCompare(b.recipe_id)));
      setShowCreate(false);
      setMessage(`已新增 ${created.recipe_id} ${created.recipe_name}`);
      await loadDetail(created.recipe_id);
      const meta = await adminApi.getMeta();
      setNextRecipeId(meta.next_recipe_id);
      setCreateForm({ ...EMPTY_RECIPE, recipe_id: meta.next_recipe_id });
    } catch (err) {
      setError(err instanceof AdminApiError ? err.message : "创建失败");
    } finally {
      setCreating(false);
    }
  };

  const handleDeleteRecipe = async () => {
    if (!selectedId || !detail) {
      return;
    }
    if (!window.confirm(`确定删除 ${selectedId} ${detail.recipe_name}？`)) {
      return;
    }
    setError(null);
    setMessage(null);
    try {
      await adminApi.deleteRecipe(selectedId);
      setRecipes((prev) => prev.filter((item) => item.recipe_id !== selectedId));
      setSelectedId(null);
      setDetail(null);
      setIngredientRows([]);
      setMessage(`已删除 ${selectedId}`);
    } catch (err) {
      setError(err instanceof AdminApiError ? err.message : "删除失败");
    }
  };

  const addIngredientRow = () => {
    const firstProduct = products[0];
    setIngredientRows((prev) => [
      ...prev,
      {
        product_id: firstProduct?.product_id ?? "",
        quantity_per_base_serving: 1,
        unit: firstProduct?.unit ?? "份",
      },
    ]);
  };

  const updateIngredientRow = (
    index: number,
    patch: Partial<RecipeIngredientInput>
  ) => {
    setIngredientRows((prev) =>
      prev.map((row, rowIndex) => (rowIndex === index ? { ...row, ...patch } : row))
    );
  };

  const removeIngredientRow = (index: number) => {
    setIngredientRows((prev) => prev.filter((_, rowIndex) => rowIndex !== index));
  };

  if (loading) {
    return <p className="text-sm text-gray-500">加载菜谱...</p>;
  }

  return (
    <div className="space-y-4">
      {error && (
        <div className="rounded-lg bg-red-50 px-4 py-3 text-sm text-red-700">{error}</div>
      )}
      {message && (
        <div className="rounded-lg bg-emerald-50 px-4 py-3 text-sm text-emerald-700">
          {message}
        </div>
      )}

      <div className="flex justify-end">
        <button
          type="button"
          onClick={() => {
            setShowCreate((value) => !value);
            setCreateForm((prev) => ({ ...prev, recipe_id: nextRecipeId }));
          }}
          className="rounded-lg bg-emerald-600 px-3 py-2 text-sm font-medium text-white"
        >
          {showCreate ? "取消新增" : "新增菜谱"}
        </button>
      </div>

      {showCreate && (
        <section className="rounded-2xl bg-white p-4 shadow-sm ring-1 ring-gray-200">
          <h2 className="mb-3 font-semibold text-gray-900">新增菜谱</h2>
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="block text-sm">
              <span className="text-gray-600">ID</span>
              <input
                value={createForm.recipe_id}
                onChange={(event) =>
                  setCreateForm({ ...createForm, recipe_id: event.target.value })
                }
                placeholder={nextRecipeId}
                className="mt-1 w-full rounded-lg border border-gray-300 px-3 py-2"
              />
            </label>
            <label className="block text-sm">
              <span className="text-gray-600">菜名 *</span>
              <input
                value={createForm.recipe_name}
                onChange={(event) =>
                  setCreateForm({ ...createForm, recipe_name: event.target.value })
                }
                className="mt-1 w-full rounded-lg border border-gray-300 px-3 py-2"
              />
            </label>
            <label className="block text-sm sm:col-span-2">
              <span className="text-gray-600">分类标签（| 分隔）</span>
              <input
                value={createForm.category_tags}
                onChange={(event) =>
                  setCreateForm({ ...createForm, category_tags: event.target.value })
                }
                className="mt-1 w-full rounded-lg border border-gray-300 px-3 py-2"
              />
            </label>
          </div>
          <button
            type="button"
            disabled={creating || !createForm.recipe_name.trim()}
            onClick={() => void handleCreateRecipe()}
            className="mt-4 rounded-lg bg-emerald-600 px-4 py-2 text-sm font-medium text-white disabled:opacity-50"
          >
            {creating ? "创建中..." : "确认新增"}
          </button>
        </section>
      )}

      <div className="grid gap-4 lg:grid-cols-[280px_1fr]">
        <aside className="rounded-2xl bg-white p-3 shadow-sm ring-1 ring-gray-200">
          <h2 className="px-2 py-1 text-sm font-semibold text-gray-900">菜谱列表</h2>
          <ul className="mt-2 max-h-[70vh] space-y-1 overflow-y-auto">
            {recipes.map((recipe) => (
              <li key={recipe.recipe_id}>
                <button
                  type="button"
                  onClick={() => void loadDetail(recipe.recipe_id)}
                  className={[
                    "w-full rounded-lg px-2 py-2 text-left text-sm",
                    selectedId === recipe.recipe_id
                      ? "bg-emerald-50 text-emerald-800"
                      : "text-gray-700 hover:bg-gray-50",
                  ].join(" ")}
                >
                  <span className="font-medium">{recipe.recipe_name}</span>
                  <span className="mt-0.5 block text-xs text-gray-500">{recipe.recipe_id}</span>
                </button>
              </li>
            ))}
          </ul>
        </aside>

        <section className="rounded-2xl bg-white p-4 shadow-sm ring-1 ring-gray-200">
          {!selectedId && (
            <p className="text-sm text-gray-500">请从左侧选择菜谱进行编辑</p>
          )}
          {detailLoading && <p className="text-sm text-gray-500">加载详情...</p>}

          {detail && !detailLoading && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="font-semibold text-gray-900">
                  {detail.recipe_id} · {detail.recipe_name}
                </h2>
                <button
                  type="button"
                  onClick={() => void handleDeleteRecipe()}
                  className="text-sm text-red-600"
                >
                  删除菜谱
                </button>
              </div>

              <div>
                <span className="text-sm text-gray-600">封面图</span>
                <div className="mt-1">
                  <AdminImageUpload
                    entity="recipe"
                    entityId={detail.recipe_id}
                    imageUrl={detail.image_url}
                    alt={detail.recipe_name}
                    size="md"
                    onUploaded={(imageUrl) => {
                      setDetail({ ...detail, image_url: imageUrl });
                      setRecipes((prev) =>
                        prev.map((item) =>
                          item.recipe_id === detail.recipe_id
                            ? { ...item, image_url: imageUrl }
                            : item
                        )
                      );
                    }}
                  />
                </div>
              </div>

              <label className="block">
                <span className="text-sm text-gray-600">菜名</span>
                <input
                  value={detail.recipe_name}
                  onChange={(event) =>
                    setDetail({ ...detail, recipe_name: event.target.value })
                  }
                  className="mt-1 w-full rounded-lg border border-gray-300 px-3 py-2 text-sm"
                />
              </label>

              <label className="block">
                <span className="text-sm text-gray-600">分类标签（| 分隔）</span>
                <input
                  value={detail.category_tags}
                  onChange={(event) =>
                    setDetail({ ...detail, category_tags: event.target.value })
                  }
                  className="mt-1 w-full rounded-lg border border-gray-300 px-3 py-2 text-sm"
                />
              </label>

              <div className="grid gap-3 sm:grid-cols-3">
                <label className="block">
                  <span className="text-sm text-gray-600">用时（分钟）</span>
                  <input
                    type="number"
                    value={detail.cooking_time_minutes ?? ""}
                    onChange={(event) =>
                      setDetail({
                        ...detail,
                        cooking_time_minutes:
                          event.target.value === "" ? null : Number(event.target.value),
                      })
                    }
                    className="mt-1 w-full rounded-lg border border-gray-300 px-3 py-2 text-sm"
                  />
                </label>
                <label className="block">
                  <span className="text-sm text-gray-600">难度</span>
                  <input
                    value={detail.difficulty ?? ""}
                    onChange={(event) =>
                      setDetail({ ...detail, difficulty: event.target.value || null })
                    }
                    className="mt-1 w-full rounded-lg border border-gray-300 px-3 py-2 text-sm"
                  />
                </label>
                <label className="block">
                  <span className="text-sm text-gray-600">健康标签</span>
                  <input
                    value={detail.health_tags ?? ""}
                    onChange={(event) =>
                      setDetail({ ...detail, health_tags: event.target.value })
                    }
                    className="mt-1 w-full rounded-lg border border-gray-300 px-3 py-2 text-sm"
                  />
                </label>
              </div>

              <label className="block">
                <span className="text-sm text-gray-600">做法步骤</span>
                <textarea
                  value={detail.steps}
                  onChange={(event) => setDetail({ ...detail, steps: event.target.value })}
                  rows={6}
                  className="mt-1 w-full rounded-lg border border-gray-300 px-3 py-2 text-sm"
                />
              </label>

              <button
                type="button"
                disabled={saving}
                onClick={() => void handleSaveRecipe()}
                className="rounded-lg bg-emerald-600 px-4 py-2 text-sm font-medium text-white disabled:opacity-50"
              >
                {saving ? "保存中..." : "保存菜谱信息"}
              </button>

              <div className="border-t border-gray-200 pt-4">
                <div className="mb-3 flex items-center justify-between">
                  <h3 className="text-sm font-medium text-gray-900">食材关联</h3>
                  <button
                    type="button"
                    onClick={addIngredientRow}
                    className="text-sm text-emerald-600"
                  >
                    + 添加食材
                  </button>
                </div>

                <div className="space-y-2">
                  {ingredientRows.length === 0 && (
                    <p className="text-sm text-gray-500">暂无食材，点击「添加食材」</p>
                  )}
                  {ingredientRows.map((row, index) => {
                    const product = products.find((item) => item.product_id === row.product_id);
                    return (
                      <div
                        key={`${row.product_id}-${index}`}
                        className="grid gap-2 rounded-lg bg-gray-50 p-3 sm:grid-cols-[1fr_100px_80px_auto]"
                      >
                        <select
                          value={row.product_id}
                          onChange={(event) => {
                            const nextProduct = products.find(
                              (item) => item.product_id === event.target.value
                            );
                            updateIngredientRow(index, {
                              product_id: event.target.value,
                              unit: nextProduct?.unit ?? row.unit,
                            });
                          }}
                          className="rounded border border-gray-300 px-2 py-1 text-sm"
                        >
                          {products.map((item) => (
                            <option key={item.product_id} value={item.product_id}>
                              {item.product_name} ({item.product_id})
                            </option>
                          ))}
                        </select>
                        <input
                          type="number"
                          step="0.01"
                          min="0.01"
                          value={row.quantity_per_base_serving}
                          onChange={(event) =>
                            updateIngredientRow(index, {
                              quantity_per_base_serving: Number(event.target.value),
                            })
                          }
                          className="rounded border border-gray-300 px-2 py-1 text-sm"
                          placeholder="用量"
                        />
                        <input
                          value={row.unit}
                          onChange={(event) =>
                            updateIngredientRow(index, { unit: event.target.value })
                          }
                          className="rounded border border-gray-300 px-2 py-1 text-sm"
                          placeholder="单位"
                        />
                        <button
                          type="button"
                          onClick={() => removeIngredientRow(index)}
                          className="text-sm text-red-600"
                        >
                          移除
                        </button>
                        {product && (
                          <p className="sm:col-span-4 text-xs text-gray-500">
                            货架：{product.shelf_zone}
                            {product.is_on_sale === 1 && " · 特价"}
                          </p>
                        )}
                      </div>
                    );
                  })}
                </div>

                <button
                  type="button"
                  disabled={savingIngredients}
                  onClick={() => void handleSaveIngredients()}
                  className="mt-4 rounded-lg border border-emerald-600 px-4 py-2 text-sm font-medium text-emerald-700 disabled:opacity-50"
                >
                  {savingIngredients ? "保存中..." : "保存食材关联"}
                </button>
              </div>
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
