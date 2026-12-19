import test from 'node:test';
import assert from 'node:assert/strict';
import {facadeMarks} from '../diamond3d/diamond-marks.js';
import {Vector3} from '../diamond3d/vendor/three.module.min.js';
import {X} from '../diamond3d/architecture.js';

test('as duas faces altas exibem a assinatura Diamond legível pelo lado de fora',()=>{
  const marks=facadeMarks();
  try{
    const signs=marks.group.children.filter(mesh=>mesh.position.y>45);
    const garage=marks.group.children.find(mesh=>mesh.position.z < -28);
    assert.equal(signs.length,2);
    assert.deepEqual(signs.map(mesh=>Math.sign(mesh.position.x)).sort(),[-1,1]);
    for(const sign of signs){
      const side=Math.sign(sign.position.x);
      assert.equal(sign.geometry,garage.geometry,'mesmo wordmark oficial da garagem');
      assert.ok(Math.abs(sign.position.x)>X && Math.abs(sign.position.x)<X+.05);
      const normal=new Vector3(0,0,1).applyQuaternion(sign.quaternion);
      const right=new Vector3(1,0,0).applyQuaternion(sign.quaternion);
      assert.ok(normal.x*side>.999 && right.z*side<-.999,'frente para fora e eixo de leitura da esquerda para a direita');
      assert.ok(sign.scale.x>0 && sign.scale.x===sign.scale.y);
    }
    marks.cut(42);
    assert.ok(signs.every(mesh=>!mesh.visible));
    marks.cut(Infinity);
    assert.ok(signs.every(mesh=>mesh.visible));
  }finally{marks.dispose();}
});
