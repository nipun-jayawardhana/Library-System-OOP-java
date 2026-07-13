package com.library;

/**
 * Concrete class representing a Student Member.
 * Implements a maximum borrow limit of 3 items.
 */
public class StudentMember extends Member {

    public StudentMember(String memberId, String name) {
        super(memberId, name);
    }

    @Override
    public int getMaxBorrowLimit() {
        return 3;
    }

    @Override
    public String getMemberType() {
        return "Student";
    }
}
