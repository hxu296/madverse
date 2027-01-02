// The six corners of the mapped roof also locate the timber columns.
export const gazeboId=989760824;
export function gazeboPosts(b){
  const p=b[6][0],posts=[];
  for(let i=0;i<p.length;i+=2)posts.push([p[i],p[i+1]]);
  return posts
}
