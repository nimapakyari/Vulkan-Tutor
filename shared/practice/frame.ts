import { milliseconds } from "./motionDuration.ts";
import { installDisclosureMotion } from "./disclosureMotion.ts";
import { installIconTooltips } from "../ui/iconTooltips.ts";
import { focusedReviewLabel, installReviewControls, reviewActionStyle, reviewLabel } from "./reviewControl.ts";
import { fitDiagram } from "./fitDiagram.ts";
import { practiceSkin } from "./skin.ts";
import { checkPractice } from "./check.ts";
import { embeddedTeachingStage, teachingStage } from "./teachingStage.ts";
import { installWritingFeedback, writingFeedbackStyle } from "./writingFeedback.ts";
import { maxCoachingAnswer } from "../contracts/study.ts";
import { sceneAppearance } from "./sceneAppearance.ts";
import { installFrameAudio } from "./frameAudio.ts";
import { installFrameDictation, insertDictation } from "./frameDictation.ts";
import { installLearnerActions } from "./frameLearnerAction.ts";
import { installStepChoices } from "./stepChoices.ts";
import { installFeedbackMotion } from "./feedbackMotion.ts";
import { installChartEntrance, installReadingMotion, installEmptyFeedback, installTableMotion, interactionMotionStyle } from "./interactionMotion.ts";
import { installAnswerFeedback, showAnswerSpark } from "./answerFeedback.ts";
import { playStudyCue } from "../ui/studyCue.ts";
import { installActivityActions, installHeaderHint } from "./activityActions.ts";

const policy = "default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; " +
  "img-src data: blob:; media-src data: blob:; font-src data:; connect-src 'none'; " +
  "object-src 'none'; frame-src 'none'; worker-src 'none'; base-uri 'none'; form-action 'none'";

export function practiceDocument(source: string, token: string, initialState: unknown, libraries: string[], {
  dark = false, palette = "", latinFont = "", headingFont = "", enhancements = [], embedded = false, writingFeedback = false, audioMuted = false, speechEnabled = true,
  adaptStepChoices = false, motion = true, inlineReview = false, languageTheme = inlineReview, timedLanguagePractice = false, hostExampleCount = false,
  hostReset = false, hostHint = false, recipeTitle = "", restarting = false, trackCompletion = inlineReview, trackLearnerActions = false,
}: { dark?: boolean; palette?: string; latinFont?: string; headingFont?: string; enhancements?: string[]; embedded?: boolean; writingFeedback?: boolean;
  audioMuted?: boolean; speechEnabled?: boolean; adaptStepChoices?: boolean; motion?: boolean; inlineReview?: boolean; languageTheme?: boolean;
  timedLanguagePractice?: boolean; hostExampleCount?: boolean; hostReset?: boolean; hostHint?: boolean; recipeTitle?: string; restarting?: boolean;
  trackCompletion?: boolean; trackLearnerActions?: boolean } = {}) {
  const state = JSON.stringify(initialState).replaceAll("<", "\\u003c");
  const actionLabel = JSON.stringify(inlineReview ? focusedReviewLabel : reviewLabel);
  return [
    '<!doctype html><html lang="en"' + (dark ? ' data-dark' : '') + (embedded ? ' data-any-embedded' : '') + (inlineReview ? ' data-language-practice' : '') +
      (languageTheme ? ' data-language-theme' : '') + (timedLanguagePractice ? ' data-language-exam' : '') + (hostExampleCount ? ' data-host-example-count' : '') +
      (speechEnabled ? '' : ' data-speech-unavailable') + (motion ? '' : ' data-practice-motion="reduced"') + '><head><meta charset="utf-8">',
    '<meta name="viewport" content="width=device-width,initial-scale=1">',
    '<meta http-equiv="Content-Security-Policy" content="' + policy + '">',
    '<style id="any-theme">',
    latinFont ? '@font-face{font-family:Any Latin;src:url("' + latinFont + '") format("woff2");font-weight:200 800;font-display:swap}' : '',
    headingFont ? '@font-face{font-family:"Rethink Sans Variable";src:url("' + headingFont + '") format("woff2");font-weight:400 800;font-display:swap}' : '',
    palette,
    ':root{--font-ui:Any Latin,var(--font-script,system-ui,sans-serif);--activity-heading-font:var(--font-heading,var(--font-ui));--border:var(--line);--surface:transparent;--purple:var(--primary);color:var(--ink);font-family:var(--font-ui);font-size:16px;line-height:1.55}',
    ':where(h1,h2,h3,h4,h5,h6,[role=heading]){font-family:var(--activity-heading-font)}',
    '*,*::before,*::after{box-sizing:border-box} body{margin:0;overflow-wrap:anywhere}',
    '[hidden],html[data-host-sequence-solved] [data-activity-action=reset]{display:none!important}',
    // The lesson header owns restart. Preserve tools that only clear notes, a sketch or a camera angle.
    hostHint ? 'html body button[data-header-hint]{display:none!important}' : "",
    hostReset ? 'html [data-activity-action=reset]:not(#pitch-clear,#workshop-clear,#scene-orbit-reset,#deck-review){display:none!important}' : "",
    'html[data-speech-unavailable] :is([data-any-speech],#listening-play,#gap-listen,#deck-listen,#lab-listen){display:none!important}',
    'html[data-speech-unavailable] #listening-transcript{display:block!important}',
    'html[data-host-sequence-solved] [data-activity-region=actions]:not(:has(:is(button,input,[role=button]):not([hidden],[disabled],[aria-disabled=true],[data-activity-action=reset]))){display:none!important}',
    'html:root,html body,[data-any-activity-root]{background:transparent!important}',
    'html:root,html body{height:auto!important;min-height:0!important;scroll-behavior:auto!important}',
    'html:root[data-any-embedded]{overflow-y:hidden!important}',
    '[data-any-activity-root]{box-shadow:none!important;border-color:transparent!important;padding:0!important}',
    'button,input,select,textarea{font:inherit} button{cursor:pointer} button:disabled{cursor:default}',
    ':where(button,input,textarea,select,[role=button]){transition:background-color var(--press-duration) ease,border-color var(--press-duration) ease}',
    ':is(button,[role=button],input[type=submit]){animation:none!important}',
    ':where(button:not(:disabled),[role=button]:not([aria-disabled=true])):active{scale:var(--control-scale)}',
    ':where(input,textarea)::placeholder{color:var(--muted);opacity:1}',
    'body :is(input,textarea)[data-dictatable]{padding-right:42px!important;min-height:38px;box-sizing:border-box}',
    practiceSkin,
    teachingStage,
    embedded ? embeddedTeachingStage : "",
    writingFeedback ? writingFeedbackStyle : "",
    ':focus-visible{outline:2px solid var(--focus);outline-offset:-2px} svg,canvas,img,video{max-width:100%} :where(img,video){height:auto}',
    'html[data-practice-motion=reduced] *,html[data-practice-motion=reduced] *::before,html[data-practice-motion=reduced] *::after{scroll-behavior:auto!important;animation-duration:.01ms!important;transition:none!important}',
    '@media(prefers-reduced-motion:reduce){*,*::before,*::after{scroll-behavior:auto !important;animation-duration:0.01ms !important;transition:none !important}}',
    '</style><script>(() => {',
    'const audio=(' + installFrameAudio.toString() + ')(' + String(audioMuted) + ');',
    'const motionQuery=matchMedia("(prefers-reduced-motion: reduce)");const activityMotion=Object.freeze({get matches(){return motionQuery.matches||document.documentElement.dataset.practiceMotion==="reduced"},addEventListener:motionQuery.addEventListener.bind(motionQuery),removeEventListener:motionQuery.removeEventListener.bind(motionQuery)});',
    'const {actionSelector,isCheckAction}=(' + installActivityActions.toString() + ')(' +
      JSON.stringify(recipeTitle).replaceAll("<", "\\u003c") + ',' + String(hostHint) + ');',
    'const durationMs=' + milliseconds.toString() + ';',
    '(' + installDisclosureMotion.toString() + ')(durationMs);',
    'const updateTable=(' + installTableMotion.toString() + ')(durationMs,activityMotion);',
    // Transfer the private port before any activity code can run.
    'const {port1,port2}=new MessageChannel();const post=port1.postMessage.bind(port1);',
    'parent.postMessage({app:"any-practice",token:' + JSON.stringify(token) + '},"*",[port2]);',
    'const send = (kind, data) => post({kind,data});const now=performance.now.bind(performance);',
    'const dictation=(' + installFrameDictation.toString() + ')(send,' + insertDictation.toString() + ');',
    trackLearnerActions ? '(' + installLearnerActions.toString() + ')(send,dictation);' : '',
    'port1.addEventListener("message",({data:m})=>{',
    'if(m.kind==="dictation-enabled")dictation.enable(m.enabled===true);',
    'if(m.kind==="dictation-start")dictation.start(m.target);',
    'if(m.kind==="dictation-text")dictation.insert(m.target,m.text,m.focus===true);',
    '});',
    'const answerFeedback=(' + installAnswerFeedback.toString() + ')(audio.isMuted,activityMotion,' + playStudyCue.toString() + ',' + showAnswerSpark.toString() + ',isCheckAction,correct=>send("local-verdict",correct));',
    'let lastGesture=-Infinity;for(const name of ["click","input","keydown","touchend","pointerup"]) document.addEventListener(name,event=>{if(event.isTrusted)lastGesture=now()},true);',
    'let lastExportGesture=-Infinity;document.addEventListener("click",event=>{const button=event.target.closest?.("button,a,[role=button]");if(event.isTrusted&&button&&/(download|export|save)/i.test(button.getAttribute("aria-label")||button.textContent||""))lastExportGesture=now()},true);',
    'const recentGesture=()=>now()-lastGesture<8000;',
    'const afterGesture=(kind,data)=>{if(recentGesture())send(kind,data)};',
    'let reviewActivation=false;document.addEventListener("click",event=>{if(!event.isTrusted)return;reviewActivation=Boolean(event.target.closest?.("button:is([data-ai-review],#quiz-ask):not(:disabled):not([hidden]):not([aria-disabled=true])"));if(reviewActivation)setTimeout(()=>{reviewActivation=false},0)},true);',
    'const requests=new Map();let sequence=0;',
    'function request(kind,data,timeout,error){return new Promise((resolve,reject)=>{const id=++sequence;const timer=setTimeout(()=>{requests.delete(id);reject(new Error(error))},timeout);requests.set(id,{resolve,reject,timer});send(kind,{id,data})})}',
    // Let synchronous recipe updates save the final draft before posting completion.
    'let lastSuccessfulReview=-Infinity;const complete=({outcome}={})=>{if(!' + String(trackCompletion) + '||!["correct","incorrect","reviewed","finished"].includes(outcome))return;if(recentGesture()||now()-lastSuccessfulReview<1000)queueMicrotask(()=>send("complete",{outcome}))};',
    'function coach(data){if(!reviewActivation)return Promise.reject(new Error("Choose Review my answer to request feedback."));reviewActivation=false;return request("coach",data,95000,"Feedback took too long. Try again.").then(result=>{if(typeof result?.feedback==="string"&&result.feedback.trim())lastSuccessfulReview=now();return result})}',
    'function lessonMedia(){return request("lesson-media",null,9000,"This clip couldn’t load.")}',
    writingFeedback ? '(' + installWritingFeedback.toString() + ')(coach,' + maxCoachingAnswer + ',' + actionLabel + ',' + inlineReview + ',complete);' : "",
    '(' + installIconTooltips.toString() + ')({hoverDelay:260});',
    '(' + installReviewControls.toString() + ')(' + actionLabel + ');',
    'const noteFeedback=' + (motion ? '(' + installFeedbackMotion.toString() + ')(durationMs)' : 'undefined') + ';',
    motion ? '(' + installReadingMotion.toString() + ')(activityMotion);' : '',
    motion ? '(' + installChartEntrance.toString() + ')(activityMotion);' : '',
    '(' + installEmptyFeedback.toString() + ')();',
    hostHint ? 'const activateHint=(' + installHeaderHint.toString() + ')(send,()=>{if(help!=="solution")help="hint"});' : 'const activateHint=()=>{};',
    'port1.onmessage=({data:m})=>{if(m.kind==="hint"){activateHint();return}if(m.kind==="reader"){if(m.tone)document.documentElement.dataset.readingTone=m.tone;else delete document.documentElement.dataset.readingTone;return}if(m.kind==="mounted"){document.body.inert=false;return}if(m.kind==="theme"){document.documentElement.toggleAttribute("data-dark",m.dark===true);return}if(m.kind==="audio"){audio.setMuted(m.muted===true);return}if(m.kind==="sequence"){document.documentElement.toggleAttribute("data-host-sequence-solved",m.solved===true);return}if(m.kind==="minimum-height"&&Number.isFinite(m.pixels)){document.documentElement.style.setProperty("--any-activity-min",Math.max(0,Math.min(1600,m.pixels))+"px");return}if(m.kind==="measure"){if(document.readyState!=="loading")measure(true);return}const request=requests.get(m.id);if(!request)return;requests.delete(m.id);clearTimeout(request.timer);noteFeedback?.();if(m.error)request.reject(new Error(m.error));else request.resolve(m.result)};',
    'const check=(' + checkPractice.toString() + ');',
    'let help="none";function markHelp(level){if(recentGesture()&&(level==="hint"||level==="solution"))help=help==="solution"?"solution":level}',
    'document.addEventListener("click",event=>{if(!event.isTrusted)return;const button=event.target.closest?.("button");const label=button?.getAttribute("aria-label")||button?.textContent||"";if(["next","reset"].includes(button?.dataset.activityAction)||/^(next|restart|start over)/i.test(label.trim()))help="none";else if(/hint/i.test(label))markHelp("hint");else if(/solution|reveal answer/i.test(label))markHelp("solution")},true);',
    'function reportAnswer(data,assistance){if(!recentGesture())return;answerFeedback(data?.correct);send("answer",{...data,help:assistance});}',
    'Object.defineProperty(window,"any",{value:Object.freeze({initialState:' + state + ',motion:activityMotion,updateTable,markHelp,answer:(data)=>reportAnswer(data,help==="none"?"unknown":help),check:(data)=>check(data,grade=>reportAnswer(grade,help)),speechAvailable:' + String(speechEnabled) + ',speak:(text,language)=>{if(' + String(speechEnabled) + '&&!audio.isMuted())afterGesture("speak",language ? {text,language} : text)},soundMuted:audio.isMuted,saveState:(data)=>{if(dictation.inserting||recentGesture()||document.documentElement.hasAttribute("data-language-practice")&&now()-lastSuccessfulReview<1000)send("save",data)},complete,download:(data)=>{if(now()-lastExportGesture<1500)send("download",data)},coach,lessonMedia})});',
    // Browsers can mask harmless layout warnings behind the generic error for an opaque frame.
    'function reportError(value){const message=String(value??"").trim();if(message&&message!=="Script error."&&!message.includes("ResizeObserver loop"))send("error",message.slice(0,280))}',
    'addEventListener("error",event=>reportError(event.error??event.message));',
    'addEventListener("unhandledrejection",event=>reportError(event.reason));',
    'document.addEventListener("click",event=>{if(event.target.closest?.("a[href]"))event.preventDefault()},true);',
    // Keep native validation and submit listeners available. Neither this listener nor the CSP allows a form navigation.
    'addEventListener("submit",event=>event.preventDefault(),true);',
    'document.addEventListener("click",event=>{if(event.isTrusted&&event.target.closest?.("[data-activity-action=reset]"))send("activity-reset",null)},true);',
    'let checkSequence=0;document.addEventListener("click",event=>{const button=event.target.closest?.(actionSelector);if(!event.isTrusted||!isCheckAction(button))return;const index=++checkSequence;send("check-notice","");if(button.hasAttribute("data-scene-local-check"))return;const before=document.body.innerText;setTimeout(()=>{if(index!==checkSequence||requests.size||document.body.innerText!==before||button.hasAttribute("disabled"))return;const invalid=button.form&&!button.form.checkValidity();send("check-notice",invalid?"Complete the required fields, then check again.":"No feedback appeared. Try again or rebuild this practice.")},850)},true);',
    'let measuredFonts=false,lastHeight=0;function measure(force=false){const body=document.body;if(!measuredFonts||!body||!document.documentElement.clientWidth)return;const height=Math.ceil(Math.max(1,body.getBoundingClientRect().height,body.scrollHeight));if(force||height!==lastHeight){lastHeight=height;send("height",{pixels:height,interacted:recentGesture()})}}',
    speechEnabled ? "" : 'document.addEventListener("DOMContentLoaded",()=>{const transcript=document.getElementById("listening-transcript");if(transcript){transcript.hidden=false;transcript.open=true;document.querySelector(".listening-questions")?.before(transcript)}});',
    'document.addEventListener("DOMContentLoaded",()=>{const show=()=>{if(!measuredFonts){measuredFonts=true;new ResizeObserver(()=>measure()).observe(document.body)}measure(true)};const fallback=setTimeout(show,800);document.fonts.ready.then(()=>{clearTimeout(fallback);show()})});',
    '})();', '(' + fitDiagram.toString() + ')();',
    ...(adaptStepChoices ? ['(' + installStepChoices.toString() + ')();'] : []),
    ...enhancements.map((script) => '(' + script + ')();'), '</script>',
    ...libraries.map((bundle) => '<script>' + bundle.replace(/<\/script/gi, '<\\/script') + '</script>'),
    restarting ? '</head><body inert>' : '</head><body>', source, '<style data-any-host-style="">', sceneAppearance, reviewActionStyle, interactionMotionStyle, '</style></body></html>',
  ].join("\n");
}
