'use strict';
const {SignError,validateDraft}=require('./sign-content.js');
const sources=require('./public-contract-templates.json');
const {applyGuarantee}=require('./sign-guarantee.js');
const {hash,canonical}=require('./sign-workflow.js');
function source(key){
 if(!Object.hasOwn(sources,key))throw new SignError(404,'Ugovor nije pronađen.');
 const s=sources[key],document=validateDraft({...structuredClone(s.data),dossier:null,parentDocumentId:null,note:'marketizo-public-contract:v1:'+key,recipientCompletion:true,contractDetails:{language:'sr',audience:'client',place:'',startDate:''},recipients:[{role:'counterparty',name:'',company:'',email:'',country:'',partyType:'business'}]});
 return {document,templateId:s.id,templateRevision:s.revision,templateSha256:hash(canonical({document,templateId:s.id,templateRevision:s.revision}))};
}
function selectGoal(document,goal){
 if(!['leads','reach'].includes(goal))throw new SignError(400,'Izaberite dogovoreni cilj garancije.');
 const doc=structuredClone(document);doc.contractDetails.guarantee=goal==='leads'?{goal:'leads'}:{goal:'reach',deferred:true};
 return doc;
}
module.exports={source,selectGoal,applyGuarantee};
