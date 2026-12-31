import {test} from 'node:test';
import assert from 'node:assert/strict';
import {parseQuestionFile} from '../lib/question-import.ts';
test("import supports decimal answers and trims text",()=>{
 assert.deepEqual(parseQuestionFile(JSON.stringify([{title:" Hinta? ",answer:3.09,unit:" € "}]).toString()),[{title:"Hinta?",answer:3.09,unit:"€"}]);
});
test("invalid inputs rejected as a whole",()=>{
 for(const data of ["invalid","[]",'{}','[null]',JSON.stringify([{title:"",answer:1,unit:"€"}]),JSON.stringify([{title:"Hinta?",answer:"3,09",unit:"€"}]),JSON.stringify([{title:"Hinta?",answer:1e16,unit:"€"}]),JSON.stringify(Array.from({length:101},()=>({title:"Hinta?",answer:1,unit:"€"})))])assert.throws(()=>parseQuestionFile(data));
});
