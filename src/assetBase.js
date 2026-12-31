// Route heavy 3D models, binary packs, and textures through the domestic Tencent CloudBase CDN
// when accessed via 2006.albert.cn (GitHub Pages), while keeping same-origin Workers (draco/basis)
// and local development completely untouched. Pass ?localAssets=1 to bypass CDN if needed.
const useDomesticCdn =
  typeof location !== "undefined" &&
  location.hostname === "2006.albert.cn" &&
  !new URLSearchParams(location.search).has("localAssets");

export const ASSET_BASE = useDomesticCdn
  ? "https://n.albert.cn/2006/"
  : import.meta.env.BASE_URL;
