SET NOCOUNT ON;
SELECT (SELECT OBJECT_NAME(i.object_id) AS [table], i.name, i.is_primary_key AS pk, i.is_unique AS [uniq], i.filter_definition AS filterDef,
  (SELECT col.name AS c, ic.is_descending_key AS d FROM sys.index_columns ic JOIN sys.columns col ON col.object_id=ic.object_id AND col.column_id=ic.column_id
   WHERE ic.object_id=i.object_id AND ic.index_id=i.index_id AND ic.is_included_column=0 ORDER BY ic.key_ordinal FOR JSON PATH) AS cols,
  (SELECT col.name AS c FROM sys.index_columns ic JOIN sys.columns col ON col.object_id=ic.object_id AND col.column_id=ic.column_id
   WHERE ic.object_id=i.object_id AND ic.index_id=i.index_id AND ic.is_included_column=1 FOR JSON PATH) AS incl
FROM sys.indexes i JOIN sys.tables t ON t.object_id=i.object_id WHERE i.type>0 ORDER BY OBJECT_NAME(i.object_id), i.index_id FOR JSON PATH) AS j;
