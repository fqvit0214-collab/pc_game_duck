import { shellName } from '../game/maps/passport';
import { shellDesigns } from '../game/maps/shells';

export function ShellString({values}:{values:string[]}){
  return <div className="shell-string" aria-label="按拾取顺序串成的贝壳">
    {values.map((id,i)=>{
      const gem=shellDesigns[Number(id.slice(5))];
      return gem && <i key={id} title={shellName(id)} style={{backgroundColor:gem.color,transform:'translateY('+Math.sin(i*.785)*13+'px)'}}>
        {gem.glyph}
      </i>;
    })}
  </div>;
}
