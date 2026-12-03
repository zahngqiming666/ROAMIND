window.XYMarket=(()=>{
 const sections={service:CommerceService,tour:CommerceTours};
 return {
  axes:(area,tab)=>sections[area].axes(tab),
  select:(area,level,id)=>sections[area].select(level,id),
  render:context=>sections[context.area].render(context),
  search:(area,query)=>sections[area].search(query)
 };
})();
