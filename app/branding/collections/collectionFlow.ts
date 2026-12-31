import type {Attachment} from "./artworkModel";
import type {BundleLine,ItemId} from "./catalog";

export const PREVIEWABLE_MIMES=["image/png","image/jpeg","image/webp"] as const;
export const canPreviewArtwork=(type:string)=>PREVIEWABLE_MIMES.some(m=>m===type);
export function artworkForStudio(files:readonly Attachment[],line:Pick<BundleLine,"item"|"useShared">,hasDraft:boolean,newFiles:readonly File[]=[]):File[]{
 // Reopening a saved design must never duplicate old source layers.
 // Explicitly uploaded images append to that draft; a fresh design receives all applicable logos.
 if(hasDraft)return newFiles.filter(f=>canPreviewArtwork(f.type));
 return files.filter(f=>f.kind==="artwork"&&(f.item===line.item||(line.useShared&&f.item==="shared"))&&canPreviewArtwork(f.type)).map(f=>f.file);
}
export function markStalePreviews(previous:readonly ItemId[],lines:readonly BundleLine[],item:string):ItemId[]{
 const affected=lines.filter(l=>l.studioColor&&(l.item===item||(item==="shared"&&l.useShared))).map(l=>l.item);
 return [...new Set([...previous,...affected])];
}
export function hasPreviewPair(files:readonly Attachment[],item:ItemId):boolean{
 return files.filter(f=>f.item===item&&f.kind==="front").length===1&&files.filter(f=>f.item===item&&f.kind==="back").length===1;
}
