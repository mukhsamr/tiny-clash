const form=document.querySelector('form');
const button=form.querySelector('button');
const status=document.querySelector('#status');

async function post(path,values){
 const response=await fetch('/api/auth/'+path,{
  method:'POST',
  headers:{'Content-Type':'application/json'},
  body:JSON.stringify(values)
 });
 const result=await response.json();
 if(!response.ok)throw Error(result.error);
}

form.addEventListener('submit',async event=>{
 event.preventDefault();
 if(button.disabled||!confirm('Permanently delete your Tiny Clash account?'))return;
 button.disabled=true;
 status.textContent='Deleting account…';
 const values=Object.fromEntries(new FormData(form));
 try{
  await post('login',values);
  await post('delete',{password:values.password});
  form.hidden=true;
  form.style.display='none';
  status.textContent='Your Tiny Clash account has been deleted.';
 }catch(error){
  status.textContent=error.message||'Could not delete your account. Try again.';
  button.disabled=false;
 }finally{
  form.elements.password.value='';
 }
});
button.disabled=false;
