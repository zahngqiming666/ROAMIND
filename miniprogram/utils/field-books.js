const library = require('./edition-library');
const themes = ['lake','forest','town','coast','snow','rail','botany','dune','isle','market'];
const names = ['湖畔来信','森间漫游','古镇拾光','潮汐笔记','雪山手记','沿线风景','植物标本','沙丘来信','海岛日记','市集漫游'];
function list() {
 const rows=wx.getStorageSync('roamind:field-books:1:'+library.scope());
 return Array.isArray(rows)?rows:[];
}
function save(book) {
 const rows=list(),i=rows.findIndex(x=>x.id===book.id);
 if(i<0)rows.unshift(book);else rows[i]=book;
 wx.setStorageSync('roamind:field-books:1:'+library.scope(),rows);
 return book;
}
function date(value=new Date()) {
 return [value.getFullYear(),String(value.getMonth()+1).padStart(2,'0'),String(value.getDate()).padStart(2,'0')].join('-');
}
module.exports={list,save,date,themes,names};
