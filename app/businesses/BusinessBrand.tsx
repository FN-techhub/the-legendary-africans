"use client";
import {useEffect,useState} from "react";
import {supabase} from "../lib/supabaseClient";
import {HOMETIME,HOMETIME_LOGO,type BusinessIdentity} from "./identity";
import styles from "./BusinessBrand.module.css";
export function BusinessBrand({compact=false}:{compact?:boolean}){
 const [profile,setProfile]=useState<BusinessIdentity>(HOMETIME);
 useEffect(()=>{let active=true;void supabase.rpc("tla_v81_public_branding_identity").then(({data,error})=>{if(active&&!error&&data?.id==="hometime")setProfile(data as BusinessIdentity);});return()=>{active=false;};},[]);
 return <div className={styles.brand}><a className={styles.logo} href="/branding/collections"><img src={HOMETIME_LOGO} alt="Hometime Branding Garage"/></a><div><strong>{profile.displayName}</strong><small>A business within The Legendary Africans</small>{!compact&&<p><a href={"tel:"+profile.phone}>{profile.phone}</a> · <a href={"mailto:"+profile.email}>{profile.email}</a><small>Online orders &amp; delivery · No walk-in outlet</small></p>}</div></div>;
}
