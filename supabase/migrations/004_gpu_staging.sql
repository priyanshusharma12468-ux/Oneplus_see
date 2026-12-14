-- No client policies. The backend signs access for one input or output at a time.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('luminous-gpu','luminous-gpu',false,4000000,array['image/jpeg','model/gltf-binary','application/json'])
on conflict (id) do nothing;
