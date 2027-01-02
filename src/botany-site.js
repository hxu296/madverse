// The six corners of the mapped roof also locate the columns.
export const gazeboId=989760824;
export function gazeboPosts(b){
  const p=b[6][0],posts=[];
  for(let i=0;i<p.length;i+=2)posts.push([p[i],p[i+1]]);
  return posts
}

// Leave the mapped path into the shelter and the opposite side open.
export const opening=i=>i===4||i===1;
export function gazeboCollisions(w,b){
  const posts=gazeboPosts(b);
  for(let i=0;i<posts.length;i++){
    const [x,z]=posts[i],[u,v]=posts[(i+1)%posts.length];
    w.circle(x,z,.12,'post');
    if(opening(i))continue;
    for(let j=1;j<12;j++)w.circle(x+(u-x)*j/12,z+(v-z)*j/12,.073,'rail',{height:1})
  }
}
