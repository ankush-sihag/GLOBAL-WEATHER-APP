const numbers=[1,2,3,4,5,6];
const evenNoWithMap= numbers.map(x=> x%2===0);
const evenNoWithFilter= numbers.filter(y=>y%2===0)

console.log(evenNoWithFilter)
console.log(evenNoWithMap)