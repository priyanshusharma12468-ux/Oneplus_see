// Blank means no limit. Reject malformed grouping instead of silently changing the price.
export function parseBudget(input) {
  const value=input.trim();
  if(!value) return undefined;
  const amount=value.replace(/^(?:₹|INR|Rs\.?)\s*/i,'');
  if(!/^(?:\d+|\d{1,3}(?:,\d{3})+|\d{1,2}(?:,\d{2})+,\d{3})(?:\.\d{1,2})?$/.test(amount)) return null;
  const number=Number(amount.replaceAll(',',''));
  return number>=1 && number<=1e9 ? number : null;
}

export function storeSearches(model,budget) {
  const query=model.trim();
  const terms=encodeURIComponent(query+(budget ? ' under Rs '+budget : ''));
  return [
    {store:'Amazon',label:'Search Amazon',url:'https://www.amazon.in/s?k='+encodeURIComponent(query)+(budget?'&high-price='+budget:'')},
    {store:'Flipkart',label:'Search Flipkart',url:'https://www.flipkart.com/search?q='+terms},
    {store:'Google Shopping',label:'Compare prices',url:'https://www.google.co.in/search?tbm=shop&q='+terms},
  ];
}
