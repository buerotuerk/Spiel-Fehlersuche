export const treeHeight = 2.10;
const maxRadius = .625;
const lowerBranches = .28;
const foliageTop = 2.075;
const goldenAngle = Math.PI*(3-Math.sqrt(5));

function randomFrom(seed) {
  return () => {
    seed=(Math.imul(seed,1664525)+1013904223)>>>0;
    return seed/4294967296;
  };
}

export function radiusAt(y) {
  const ratio=Math.max(0,(foliageTop-y)/(foliageTop-lowerBranches));
  return maxRadius*ratio**.86;
}

export function ornaments() {
  const random=randomFrom(877021);
  const items=[];
  for(let i=0;i<437;i++) {
    const fraction=(i+.45)/437;
    const y=.32+1.62*(1-Math.sqrt(1-fraction));
    const size=.0135+random()*.005;
    const nested=i%5===0;
    let item;
    for(let attempt=0;attempt<80;attempt++){
      const angle=i*goldenAngle+random()*.4+attempt*.53;
      const radius=radiusAt(y)*(nested?.58+random()*.22:.78+random()*.22);
      item={x:Math.cos(angle)*radius,y:y+(random()-.5)*.043,z:Math.sin(angle)*radius,size,tint:Math.floor(random()*6)};
      if(items.every(other=>
        (other.x-item.x)**2+(other.y-item.y)**2+(other.z-item.z)**2>(other.size+size+.004)**2
      )) break;
    }
    items.push(item);
  }
  return items;
}

export function boughs() {
  const random=randomFrom(301211);
  const branches=[];
  for(let level=0;level<39;level++){
    const y=lowerBranches+level*(foliageTop-lowerBranches)/39;
    const extent=radiusAt(y);
    const limbs=Math.max(5,Math.round(11*extent/maxRadius+5));
    for(let n=0;n<limbs;n++){
      const angle=level*goldenAngle+n*2*Math.PI/limbs+(random()-.5)*.25;
      // Two offset sprays fill the volume of each branch.
      for(let spray=0;spray<2;spray++){
        branches.push({
          angle:angle+(spray?.20:-.07), y:y+(random()-.5)*.06,
          length:extent*(.78+random()*.23),
          width:Math.max(.033,extent*(.32+random()*.18)),
          base:extent*(spray?.15:.04),
          rise:(random()-.53)*.34-(1-y/treeHeight)*.12,
          roll:(random()-.5)*1.13
        });
      }
    }
  }
  return branches;
}
