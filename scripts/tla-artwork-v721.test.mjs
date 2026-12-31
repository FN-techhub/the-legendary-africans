import test from "node:test";
import assert from "node:assert/strict";
import {retryWaitSeconds,remainingRetrySeconds,RETRY_WAIT_SECONDS} from "../app/branding/collections/artworkModel.ts";
test("429 delay uses full safe default for invalid or absent values",()=>{for(const h of [null,"","0","-10","Infinity","junk","9999"])assert.equal(retryWaitSeconds(h),RETRY_WAIT_SECONDS);assert.equal(retryWaitSeconds("25"),25);});
test("retry countdown uses wall-clock deadline and clamps at zero",()=>{assert.equal(remainingRetrySeconds(10000,1000),9);assert.equal(remainingRetrySeconds(10000,9501),1);assert.equal(remainingRetrySeconds(10000,10000),0);assert.equal(remainingRetrySeconds(10000,11000),0);});
