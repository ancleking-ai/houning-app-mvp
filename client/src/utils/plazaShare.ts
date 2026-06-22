import { STORE_NAME } from "../constants/brand";

export function getPlazaShareUrl(postId: string): string {
  return `${window.location.origin}/share/plaza/${postId}`;
}

export async function sharePlazaPost(
  postId: string,
  title: string
): Promise<"shared" | "copied" | "cancelled"> {
  const url = getPlazaShareUrl(postId);

  if (typeof navigator.share === "function") {
    try {
      await navigator.share({
        title: `${title} · ${STORE_NAME}`,
        text: "来看看这道晒菜作品",
        url,
      });
      return "shared";
    } catch (err) {
      if (err instanceof DOMException && err.name === "AbortError") {
        return "cancelled";
      }
    }
  }

  try {
    await navigator.clipboard.writeText(url);
    return "copied";
  } catch {
    const input = document.createElement("textarea");
    input.value = url;
    document.body.appendChild(input);
    input.select();
    document.execCommand("copy");
    document.body.removeChild(input);
    return "copied";
  }
}
