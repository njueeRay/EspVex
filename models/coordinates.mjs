// Quarter turns clockwise from the controller's native coordinate space.
export function rotate([x,y],w,h,turns){
 if(![x,y,w,h,turns].every(Number.isInteger)||x<0||y<0||x>=w||y>=h||turns<0||turns>3)
   throw Error('TOUCH_POINT')
 return [[x,y],[h-1-y,x],[w-1-x,h-1-y],[y,w-1-x]][turns]
}

export function axes(values,map){
 if(values.length!==3||!values.every(v=>Number.isInteger(v)&&v>=-32768&&v<=32767)||
    map.length!==3||!map.every(Number.isInteger)||map.map(Math.abs).sort().join()!=='1,2,3')throw Error('IMU_AXES')
 return map.map(i=>Math.min(32767,Math.sign(i)*values[Math.abs(i)-1])||0)
}
