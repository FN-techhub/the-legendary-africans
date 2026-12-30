import type { PrintArea } from "./renderMath";
export type Side = "front" | "back";
export const TEMPLATE = {
  id: "oversized-tshirt",
  name: "Oversized cotton T-shirt",
  width: 887,
  height: 887,
  sizes: ["XS","S","M","L","XL","2XL","3XL"],
  views: {
    front: { image: "/garments-v2/oversized-tshirt/front.png", mask: "/garments-v2/oversized-tshirt/front-mask.png", area: {x:28,y:23,width:44,height:52} satisfies PrintArea },
    back: { image: "/garments-v2/oversized-tshirt/back.png", mask: "/garments-v2/oversized-tshirt/back-mask.png", area: {x:28,y:19,width:44,height:56} satisfies PrintArea },
  },
} as const;

export const HERITAGE_TEMPLATE = {
  id: "heritage-tshirt",
  name: "Heritage oversized cotton T-shirt",
  width: 1086,
  height: 1448,
  sizes: TEMPLATE.sizes,
  views: {
    front: {image:"/garments-v2/heritage-tshirt/front.png",mask:"/garments-v2/heritage-tshirt/front-mask.png",area:{x:28,y:28,width:44,height:53} satisfies PrintArea},
    back: {image:"/garments-v2/heritage-tshirt/back.png",mask:"/garments-v2/heritage-tshirt/back-mask.png",area:{x:28,y:23,width:44,height:58} satisfies PrintArea},
  },
} as const;
export const TEMPLATES = {heritage: HERITAGE_TEMPLATE,flat: TEMPLATE} as const;
export type Scene = keyof typeof TEMPLATES;
