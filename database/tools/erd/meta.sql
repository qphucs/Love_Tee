SET NOCOUNT ON;
SELECT (
SELECT t.name AS [table],
 (SELECT c.column_id AS id, c.name, ty.name AS type, c.max_length AS maxLen, c.precision AS prec, c.scale,
         c.is_nullable AS nullable, c.is_identity AS [identity], c.is_computed AS computed,
         dc.definition AS [default], cc.definition AS computedDef
  FROM sys.columns c JOIN sys.types ty ON ty.user_type_id = c.user_type_id
  LEFT JOIN sys.default_constraints dc ON dc.object_id = c.default_object_id
  LEFT JOIN sys.computed_columns cc ON cc.object_id = c.object_id AND cc.column_id = c.column_id
  WHERE c.object_id = t.object_id ORDER BY c.column_id FOR JSON PATH, INCLUDE_NULL_VALUES) AS columns,
 (SELECT i.name, i.is_primary_key AS pk, i.is_unique AS [uniq], i.is_unique_constraint AS uqc, i.has_filter AS filtered, i.filter_definition AS filterDef,
         (SELECT col.name AS c FROM sys.index_columns ic JOIN sys.columns col ON col.object_id = ic.object_id AND col.column_id = ic.column_id
          WHERE ic.object_id = i.object_id AND ic.index_id = i.index_id AND ic.is_included_column = 0 ORDER BY ic.key_ordinal FOR JSON PATH) AS cols
  FROM sys.indexes i WHERE i.object_id = t.object_id AND (i.is_primary_key = 1 OR i.is_unique = 1) FOR JSON PATH) AS indexes,
 (SELECT fk.name, OBJECT_NAME(fk.referenced_object_id) AS refTable, fk.delete_referential_action_desc AS onDelete,
         (SELECT pc.name AS c, rc.name AS r FROM sys.foreign_key_columns fkc
            JOIN sys.columns pc ON pc.object_id = fkc.parent_object_id AND pc.column_id = fkc.parent_column_id
            JOIN sys.columns rc ON rc.object_id = fkc.referenced_object_id AND rc.column_id = fkc.referenced_column_id
          WHERE fkc.constraint_object_id = fk.object_id ORDER BY fkc.constraint_column_id FOR JSON PATH) AS cols
  FROM sys.foreign_keys fk WHERE fk.parent_object_id = t.object_id FOR JSON PATH) AS fks,
 (SELECT ck.name, ck.definition FROM sys.check_constraints ck WHERE ck.parent_object_id = t.object_id FOR JSON PATH) AS checks
FROM sys.tables t ORDER BY t.name FOR JSON PATH) AS j;
