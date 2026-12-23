// The words live in words.txt. build.py puts them here.
const words=@words@
const affirmations=@affirmations@
function say(name,fill={}){return words[name].replace(/\{(\w+)\}/g,(all,key)=>key in fill?fill[key]:all)}
