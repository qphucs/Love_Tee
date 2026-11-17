package com.lovetee.common.search;

import org.hibernate.boot.model.FunctionContributions;
import org.hibernate.boot.model.FunctionContributor;
import org.hibernate.type.StandardBasicTypes;

/**
 * HQL / JPQL function ci_ai(x) = "x COLLATE Latin1_General_CI_AI": the JPQL queries of the repositories compare
 * without case and Vietnamese marks with it (Spring Data's query parser does not accept HQL's collate(x as y)).
 * Registered in META-INF/services/org.hibernate.boot.model.FunctionContributor.
 */
public class SearchFunctions implements FunctionContributor {

    @Override
    public void contributeFunctions(FunctionContributions functions) {
        functions.getFunctionRegistry().registerPattern("ci_ai", "(?1 collate " + KeywordSearch.COLLATION + ")",
                functions.getTypeConfiguration().getBasicTypeRegistry().resolve(StandardBasicTypes.STRING));
    }
}
