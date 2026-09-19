import {describe,it,expect} from 'vitest';
import {reconcileRejected} from '../state/reconcile';
describe('rejected writes',()=>{
  it('rolls back the failed reaction while keeping new messages and a draft',()=>{
    const old={messages:[{id:'1',reactions:[{emoji:'❤️',memberIds:[]}]}],draft:'before'};
    const optimistic={messages:[{id:'1',reactions:[{emoji:'❤️',memberIds:['me']}]}],draft:'before'};
    const current={messages:[...optimistic.messages,{id:'2',reactions:[]}],draft:'continued typing'};
    expect(reconcileRejected(old,optimistic,current)).toEqual({messages:[old.messages[0],{id:'2',reactions:[]}],draft:'continued typing'});
  });
  it('does not overwrite a subsequent change to the same field',()=>{
    expect(reconcileRejected({status:'old'},{status:'pending'},{status:'accepted'})).toEqual({status:'accepted'});
  });
});
