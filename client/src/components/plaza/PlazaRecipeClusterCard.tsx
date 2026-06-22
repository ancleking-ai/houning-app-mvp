import { Link } from "react-router-dom";
import type { PlazaRecipeCluster } from "../../types/api";

export default function PlazaRecipeClusterCard({ cluster }: { cluster: PlazaRecipeCluster }) {
  const cover =
    cluster.sample_post_images[0] ??
    cluster.recipe_image_url ??
    null;

  return (
    <Link
      to={`/plaza/follow/${cluster.recipe_id}`}
      className="block overflow-hidden rounded-2xl bg-white shadow-sm ring-1 ring-gray-200 active:bg-gray-50"
    >
      <div className="relative aspect-[4/3] bg-gray-100">
        {cover ? (
          <img src={cover} alt="" className="h-full w-full object-cover" />
        ) : (
          <div className="flex h-full items-center justify-center text-3xl">🍳</div>
        )}
        {cluster.sample_post_images.length > 1 && (
          <div className="absolute bottom-2 right-2 flex gap-1">
            {cluster.sample_post_images.slice(1, 3).map((url) => (
              <img
                key={url}
                src={url}
                alt=""
                className="h-10 w-10 rounded-md border-2 border-white object-cover shadow"
              />
            ))}
          </div>
        )}
      </div>
      <div className="p-3">
        <p className="line-clamp-1 font-semibold text-gray-900">{cluster.recipe_name}</p>
        <p className="mt-1 text-xs text-gray-500">
          {cluster.post_count} 人晒图 · ❤ {cluster.total_likes} · 💬 {cluster.total_comments}
        </p>
      </div>
    </Link>
  );
}
