// These are catalogue illustrations, not promises about stock or a particular supplier.
// Studio thumbnails are taken from the actual matching Heritage template.
export const VISUAL_ITEMS=[
 "tee","polo","hoodie","zip","crewneck","cap","tote","varsity","sweater","blazer","shirt","trousers","skirt","tie","pe",
 "uniform","schoolbag","book","pen","diary","calendar","badge","bottle","banner","vehicle","sign","notebook","keyring","mug","tumbler","giftbox",
 "candle","partybag","magnet","cards","umbrella","laptop","powerbank","mousepad","businesscard","deskcalendar","lanyard","wristband","flag","gazebo","stand","sampling",
 "jersey","tracksuit","scarf","gymbag","medal","trophy","robe","glass","invitation","keepsake","apron","chef","menu","coaster","packaging","napkin",
 "table","delivery","poster","sticker","album","patch",
] as const;
const known=new Set<string>(VISUAL_ITEMS);
export function productImage(item:string):string|null{return known.has(item)?"/branding-collections/products/"+item+".jpg":null;}
